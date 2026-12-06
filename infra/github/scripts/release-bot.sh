#!/usr/bin/env bash
# Legt die GitHub App „Release-Bot“ an (docs/INFRA.md → Release-Bot anlegen), über GitHubs App-Manifest:
#   1. öffnet im Browser GitHubs Seite „Create GitHub App“ mit allen Einstellungen; dort genügt ein Klick,
#   2. holt App-ID und privaten Schlüssel ab: die ID als Variable RELEASE_BOT_APP_ID und in infra/app.yaml, den
#      Schlüssel direkt als Repo-Secret RELEASE_BOT_PRIVATE_KEY (er wird nicht angezeigt und landet in keiner Datei),
#   3. öffnet die Installationsseite: dort „Only select repositories“ → dieses Repo → Install.
#
#   infra/github/scripts/release-bot.sh [--name NAME] [--port 8765] [--code CODE] [--dry-run] [--force]
#     --name     Name der App, auf ganz GitHub eindeutig (Standard: <repo>-release-bot)
#     --code     falls der Rücksprung nach 127.0.0.1 nicht klappt: den Wert code=… aus der Adresszeile des Browsers
#     --dry-run  zeigt nur das Manifest; fragt und ändert nichts
#     --force    auch wenn RELEASE_BOT_APP_ID schon gesetzt ist (legt eine weitere App an)
set -euo pipefail

cd "$(dirname "$0")"
ROOT=$(git rev-parse --show-toplevel)
APP_NAME=""
PORT=8765
CODE=""
DRY=0
FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --name) APP_NAME=$2; shift 2 ;;
    --port) PORT=$2; shift 2 ;;
    --code) CODE=$2; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --force) FORCE=1; shift ;;
    -h | --help)
      sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unbekannte Option: $1 (--help zeigt die Optionen)" >&2
      exit 2
      ;;
  esac
done

for tool in gh jq python3 openssl; do
  command -v "$tool" >/dev/null || { echo "$tool fehlt (brew install $tool)" >&2; exit 1; }
done
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
[ -n "$APP_NAME" ] || APP_NAME="$(printf '%s' "${REPO#*/}" | tr '[:upper:]' '[:lower:]')-release-bot"

# Rechte: Contents schreiben genügt für den Versions-Commit auf develop (version.yml), Tags und GitHub-Releases
# (release-tag.yml). Kein Webhook: Die App reagiert auf nichts, sie liefert nur Tokens.
MANIFEST=$(jq -cn \
  --arg name "$APP_NAME" \
  --arg url "https://github.com/$REPO" \
  --arg redirect "http://127.0.0.1:$PORT/callback" \
  --arg description "Versionsnummer auf develop, Release-Tags und GitHub-Releases für $REPO (docs/INFRA.md → Release-Bot)" \
  '{name: $name, url: $url, description: $description, public: false, redirect_url: $redirect,
    hook_attributes: {url: $url, active: false}, default_permissions: {contents: "write"}, default_events: []}')

if [ "$DRY" = 1 ]; then
  echo "Manifest für $REPO (--dry-run: nichts geändert):"
  printf '%s\n' "$MANIFEST" | jq .
  exit 0
fi

if existing=$(gh variable get RELEASE_BOT_APP_ID --repo "$REPO" 2>/dev/null) && [ "$FORCE" != 1 ]; then
  echo "RELEASE_BOT_APP_ID ist schon gesetzt (App-ID $existing). Neue App nur mit --force." >&2
  exit 1
fi

# 1. Manifest an GitHub schicken; GitHub springt mit code und state zu 127.0.0.1 zurück
if [ -z "$CODE" ]; then
  STATE=$(openssl rand -hex 16)
  CODE=$(python3 -I - "$PORT" "$STATE" "$MANIFEST" <<'PY'
import html, http.server, sys, time, webbrowser
from urllib.parse import parse_qs, urlparse

port, state, manifest = int(sys.argv[1]), sys.argv[2], sys.argv[3]
result = {}

class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, status, text):
        body = ('<!doctype html><meta charset="utf-8"><title>Release-Bot</title>' + text).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == '/':
            self.send(200, f'<form id="f" method="post" action="https://github.com/settings/apps/new?state={state}">'
                           f'<input type="hidden" name="manifest" value="{html.escape(manifest)}">'
                           '<p>Weiter zu GitHub …</p><button>Weiter zu GitHub</button></form>'
                           '<script>document.getElementById("f").submit()</script>')
        elif url.path == '/callback':
            query = parse_qs(url.query)
            if query.get('state', [''])[0] != state or not query.get('code'):
                self.send(400, '<p>Unerwarteter Rücksprung (state passt nicht). Skript neu starten.</p>')
                return
            result['code'] = query['code'][0]
            self.send(200, '<p>App angelegt. Weiter im Terminal.</p>')
        else:
            self.send(404, '')

server = http.server.HTTPServer(('127.0.0.1', port), Handler)
server.timeout = 1
start = f'http://127.0.0.1:{port}/'
print(f'Im Browser ({start}) auf GitHub „Create GitHub App for …“ klicken.', file=sys.stderr)
webbrowser.open(start)
deadline = time.time() + 15 * 60
while 'code' not in result and time.time() < deadline:
    server.handle_request()
if 'code' not in result:
    sys.exit('Kein Rücksprung von GitHub innerhalb von 15 Minuten.')
print(result['code'])
PY
  )
fi

# 2. code gegen App-ID und privaten Schlüssel tauschen (einmal, innerhalb einer Stunde). conv enthält den Schlüssel:
#    nur in Pipes weiterreichen, nie ausgeben und nicht über Here-Strings (die legt bash als Datei ab)
if ! conv=$(gh api -X POST "/app-manifests/$CODE/conversions" 2>&1); then
  echo "GitHub hat den code nicht angenommen (abgelaufen, schon benutzt oder falsch): $conv" >&2
  exit 1
fi
APP_ID=$(printf '%s' "$conv" | jq -r .id)
SLUG=$(printf '%s' "$conv" | jq -r .slug)
printf '%s' "$conv" | jq -r .pem | gh secret set RELEASE_BOT_PRIVATE_KEY --repo "$REPO" >/dev/null
conv=""
echo "App $SLUG angelegt (App-ID $APP_ID), privater Schlüssel als Secret RELEASE_BOT_PRIVATE_KEY gesetzt."

gh variable set RELEASE_BOT_APP_ID --body "$APP_ID" --repo "$REPO"
APP_ID="$APP_ID" perl -pi -e 's/^(\s*release_bot_app_id:)\s*\S+/$1 $ENV{APP_ID}/' "$ROOT/infra/app.yaml"
grep -q "release_bot_app_id: $APP_ID" "$ROOT/infra/app.yaml" && echo "infra/app.yaml: release_bot_app_id: $APP_ID (noch committen)"

# 3. Installieren: nur auf diesem Repo
INSTALL="https://github.com/apps/$SLUG/installations/new"
echo
echo "Jetzt installieren: $INSTALL"
# shellcheck disable=SC1111 # deutsche Anführungszeichen in der Ausgabe
echo "  „Only select repositories“ → ${REPO#*/} → Install"
command -v open >/dev/null && open "$INSTALL"
