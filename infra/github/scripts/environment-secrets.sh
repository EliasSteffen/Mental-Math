#!/usr/bin/env bash
# Setzt die Secrets der GitHub-Environments (docs/INFRA.md → Secrets: nur in Environments).
#
#   infra/github/scripts/environment-secrets.sh            fragt fehlende Secrets ab und setzt sie
#   infra/github/scripts/environment-secrets.sh --dry-run  zeigt nur, was fehlt; fragt nichts, ändert nichts
#   infra/github/scripts/environment-secrets.sh --force    setzt auch, was schon da ist (z. B. neuer Schlüssel)
#
# Jeder Wert wird einmal abgefragt und geht nur an `gh secret set`: nicht in eine Datei, nicht in den Verlauf der Shell,
# nicht auf den Bildschirm (Tokens verdeckt, Schlüssel als Pfad zur Datei). Braucht mehr als ein Environment denselben
# Wert (z. B. CLOUDFLARE_API_TOKEN), setzt das Skript ihn in allen. Voraussetzung: Die Environments gibt es schon
# (`terraform apply` in infra/github), und `gh` ist mit Admin-Rechten am Repo angemeldet.
set -euo pipefail
cd "$(dirname "$0")" # gh erkennt das Repo am Ordner, egal von wo aus das Skript startet

# Welches Environment welche Secrets braucht, wie local.environment_secrets in infra/github/secrets.tf
ENVIRONMENTS="production preview testflight"
secrets_for() {
  case "$1" in
    production) echo "ASC_ISSUER_ID ASC_KEY_ID ASC_KEY_P8 CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_API_TOKEN LIVE_UPDATE_SIGNING_KEY" ;;
    preview) echo "CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_API_TOKEN LIVE_UPDATE_SIGNING_KEY" ;;
    testflight) echo "ASC_ISSUER_ID ASC_KEY_ID ASC_KEY_P8" ;;
  esac
}

# Je Environment ein eigener Wert (Live-Update: je Kanal ein Schlüssel); alle anderen gelten für alle Environments
per_environment() { [ "$1" = LIVE_UPDATE_SIGNING_KEY ]; }

# Art der Eingabe: file = Pfad zu einer PEM-Datei, id = sichtbar (keine Geheimnisse), secret = verdeckt
kind() {
  case "$1" in
    ASC_KEY_P8 | LIVE_UPDATE_SIGNING_KEY) echo file ;;
    ASC_ISSUER_ID | ASC_KEY_ID | CLOUDFLARE_ACCOUNT_ID) echo id ;;
    *) echo secret ;;
  esac
}

# Wo man den Wert findet; $2 = Environment (nur für Werte je Environment)
hint() {
  case "$1" in
    ASC_ISSUER_ID) echo "App Store Connect → Benutzer und Zugriff → Integrationen → App Store Connect API, über der Tabelle" ;;
    ASC_KEY_ID) echo "dieselbe Seite, Spalte Schlüssel-ID; steht auch im Dateinamen AuthKey_<ID>.p8" ;;
    ASC_KEY_P8) echo "die Datei AuthKey_<ID>.p8 (lässt sich nur einmal herunterladen, also aus dem Passwort-Manager)" ;;
    CLOUDFLARE_ACCOUNT_ID) echo "Cloudflare-Dashboard → Workers & Pages, rechte Spalte" ;;
    CLOUDFLARE_API_TOKEN) echo "Cloudflare → My Profile → API Tokens (Rechte: README → Einmalige Einrichtung)" ;;
    LIVE_UPDATE_SIGNING_KEY)
      # shellcheck disable=SC2088 # Anzeige, kein Pfad zum Öffnen
      if [ "$2" = production ]; then echo "~/.config/mental-math/live-update-production.pem"; else echo "~/.config/mental-math/live-update-beta.pem"; fi ;;
  esac
}

# Prüft das Format, damit ein Tippfehler nicht erst im nächsten Lauf auffällt
valid() {
  case "$1" in
    ASC_ISSUER_ID) [[ "$2" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ ]] ;;
    ASC_KEY_ID) [[ "$2" =~ ^[A-Z0-9]{10}$ ]] ;;
    CLOUDFLARE_ACCOUNT_ID) [[ "$2" =~ ^[0-9a-f]{32}$ ]] ;;
    *) [ -n "$2" ] ;;
  esac
}

DRY=0
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY=1 ;;
    --force) FORCE=1 ;;
    -h | --help)
      sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unbekannte Option: $arg (--help zeigt die Optionen)" >&2
      exit 2
      ;;
  esac
done

command -v gh >/dev/null || {
  echo "gh fehlt: brew install gh, dann gh auth login" >&2
  exit 1
}
REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)

# 1. Was fehlt wo? Eine Zeile „<environment> <secret>“ je fehlendem Secret
todo=""
echo "Repo $REPO"
for env in $ENVIRONMENTS; do
  if ! existing=$(gh secret list --env "$env" --repo "$REPO" --json name -q '.[].name' 2>/dev/null); then
    echo "  $env: gibt es noch nicht, erst terraform apply in infra/github (docs/INFRA.md → Secrets)" >&2
    [ "$DRY" = 1 ] && continue
    exit 1
  fi
  missing=""
  for name in $(secrets_for "$env"); do
    if [ "$FORCE" = 1 ] || ! printf '%s\n' "$existing" | grep -qx "$name"; then
      todo="$todo$env $name"$'\n'
      missing="$missing $name"
    fi
  done
  if [ -n "$missing" ]; then echo "  $env: fehlt$missing"; else echo "  $env: vollständig"; fi
done

if [ -z "$todo" ]; then
  echo "Alle Environment-Secrets sind gesetzt."
  exit 0
fi
if [ "$DRY" = 1 ]; then
  echo "(--dry-run: nichts abgefragt, nichts geändert)"
  exit 0
fi

# 2. Wert abfragen: Ausgabe auf stdout ist der Wert, alles andere geht an stderr
read_value() {
  local name=$1 envs=$2 hint_env=$3 value path
  echo >&2
  echo "$name → $envs" >&2
  echo "  $(hint "$name" "$hint_env")" >&2
  case "$(kind "$name")" in
    file)
      # ohne -r, damit per Drag & Drop eingefügte Pfade mit „\ “ funktionieren
      # shellcheck disable=SC2162
      read -e -p "  Pfad zur Datei: " path </dev/tty
      path=${path/#\~/$HOME}
      [ -f "$path" ] || { echo "  Datei nicht gefunden: $path" >&2; return 1; }
      grep -q -- '-----BEGIN' "$path" || { echo "  Keine PEM-Datei (-----BEGIN fehlt): $path" >&2; return 1; }
      cat "$path"
      return 0
      ;;
    id) read -r -p "  Wert: " value </dev/tty ;;
    *)
      read -r -s -p "  Wert (verdeckt): " value </dev/tty
      echo >&2
      ;;
  esac
  value=$(printf '%s' "$value" | tr -d '[:space:]')
  valid "$name" "$value" || { echo "  $name hat nicht das erwartete Format, abgebrochen" >&2; return 1; }
  printf '%s' "$value"
}

# 3. Setzen: je Secret einmal fragen, dann in alle Environments, die es brauchen
set_in() {
  local name=$1 envs=$2 value env
  value=$(read_value "$name" "$envs" "${envs%% *}") || exit 1
  for env in $envs; do
    # ohne Zeilenumbruch am Ende: Tokens landen sonst mit „\n“ im HTTP-Header (PEM-Leser stört das Fehlen nicht)
    printf '%s' "$value" | gh secret set "$name" --env "$env" --repo "$REPO" >/dev/null
    echo "  gesetzt: $env / $name"
  done
}

for name in $(printf '%s' "$todo" | awk '!seen[$2]++ {print $2}'); do
  envs=$(printf '%s' "$todo" | awk -v n="$name" '$2 == n {print $1}' | tr '\n' ' ')
  envs=${envs% }
  if per_environment "$name"; then
    for env in $envs; do set_in "$name" "$env"; done
  else
    set_in "$name" "$envs"
  fi
done

echo
echo "Fertig. Stand:"
for env in $ENVIRONMENTS; do
  echo "  $env: $(gh secret list --env "$env" --repo "$REPO" --json name -q '[.[].name] | join(", ")')"
done
# shellcheck disable=SC1111 # deutsche Anführungszeichen in der Ausgabe
echo "Als Nächstes zeigt \`terraform plan\` in infra/github, ob noch etwas fehlt (Warnung „Environment-Secrets fehlen“)."
