# Infrastruktur als Code (Terraform)

`infra/` beschreibt Repo-Regeln und Infrastruktur mit [Terraform](https://developer.hashicorp.com/terraform). Drei
voneinander unabhängige Module, je mit eigenem Token und eigenem State:

| Modul | Provider | Was |
|---|---|---|
| [`infra/github`](../infra/github) | `integrations/github` | Repo-Einstellungen, Rulesets, Environments, Actions-Rechte und -Variablen, Namen der Secrets |
| [`infra/cloudflare`](../infra/cloudflare) | `cloudflare/cloudflare` | Pages-Projekte `mental-math` und `mental-math-preview` mit Domain und Durable-Object-Bindings, die Worker `mental-math-rate-limiter` und `mental-math-race-room` |
| [`infra/supabase`](../infra/supabase) | `supabase/supabase` | das Supabase-Projekt (EU) |

Alles App-Spezifische steht in [`infra/app.yaml`](../infra/app.yaml). Die öffentlichen Live-Update-Schlüssel und die
Apple-Team-ID liest `infra/github` aus [`config/live-update-keys.json`](../config/live-update-keys.json), wie die lokalen
Builds auch.

Code-Deploys laufen weiter über die Workflows (wrangler, Xcode, fastlane). Terraform beschreibt nur, *wohin* deployt
wird und *welche Regeln* gelten.

## Was bewusst nicht in Terraform steht

| Was | Wo stattdessen | Warum |
|---|---|---|
| **Werte** von Secrets (GitHub, Cloudflare, Supabase) | `gh secret set`, `npx wrangler pages secret put`, Passwort-Manager | Terraform würde sie in den State schreiben. `infra/github/secrets.tf` kennt nur die **Namen** und warnt bei jedem `plan`, wenn eins fehlt. |
| Variablen und Secrets der Pages Functions (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_JWT_KEY`, `AUTH_RP_ID`, `AUTH_RP_NAME`, `AUTH_ORIGINS`, `GOOGLE_API_KEY`, `GEMINI_MODEL`, `UMAMI_URL`, `UMAMI_WEBSITE_ID`, `PUSH_SUBJECT`, `CHAMPION_COUNT`) | Cloudflare-Dashboard oder wrangler ([README → Einmalige Einrichtung der Vorschau](../README.md#einmalige-einrichtung-der-vorschau)) | Secrets und die Umami-Adresse gehören nicht ins öffentliche Repo. `ignore_changes` in `pages.tf` sorgt dafür, dass Terraform sie nie anfasst. |
| Code der Worker, Durable-Object-Klassen und deren Migrationen | `workers/*/wrangler.toml`, Workflows `deploy-rate-limiter.yml` und `deploy-race-room.yml` | wrangler ist das Werkzeug dafür; doppelt verwaltet hieße doppelt deployt. |
| Schema, RLS, Funktionen und Cron-Jobs in Supabase | SQL im Repo (siehe [Supabase](#supabase-wo-das-schema-liegt)) | Datenbank-Migrationen sind kein Terraform-Thema. |
| **App Store Connect** (App, Store-Texte, Screenshots, Einreichung, TestFlight) | fastlane ([`fastlane/`](../fastlane), `app-store.yml`) und `ios.yml` | fastlane ist dort das Standardwerkzeug; einen gepflegten Terraform-Provider für App Store Connect gibt es nicht. |
| **Umami** (Vercel-Projekt, Neon-Datenbank) | eigenes Vercel-Projekt | wird von mehreren Apps geteilt und gehört keiner einzelnen; die Adresse steht nie im Repo. Eine App braucht nur ihre Website-ID in Umami ([README → Nutzungsstatistik](../README.md#nutzungsstatistik-umami)). |
| DNS von `elias-steffen.de` | Strato | Die Zone liegt nicht bei Cloudflare: Die CNAMEs auf `<projekt>.pages.dev` setzt man bei Strato von Hand. |
| Apple-Developer-Konto (App-ID, Capabilities, Zertifikate) | developer.apple.com, Xcode | Xcode verwaltet Zertifikate und Profile über den App-Store-Connect-Schlüssel ([README → iOS-App](../README.md#ios-app-app-store)). |

## Abhängigkeiten: Dependabot und gepinnte Actions

- [`.github/dependabot.yml`](../.github/dependabot.yml): montags je ein gebündelter PR für Actions, npm (Minor und
  Patch; `@playwright/test` von Hand, weil Image und Referenzbilder dazu passen müssen) und die Terraform-Provider.
- Dependabot-Warnungen und Sicherheits-Updates sind an (`infra/github/repository.tf`).
- Alle Actions sind auf Commit-SHAs gepinnt, die Version steht als Kommentar dahinter; GitHub lehnt ungepinnte
  Actions ab (`sha_pinning_required`). Ein Tag wie `@v4` kann der Herausgeber jederzeit auf anderen Code zeigen lassen,
  ein SHA nicht. **Reihenfolge:** `sha_pinning_required` erst anwenden, wenn die gepinnten Workflows auch auf
  `release` liegen (nach dem nächsten Release). Sonst scheitern Läufe auf `release` und `hotfix/*` an den alten Tags.
  Bis dahin `terraform apply -target=…` für die übrigen Änderungen oder die Zeile vorerst auskommentieren.
- Dependabot-PRs bekommen keine Secrets: Sie laufen ohne Vorschau-Deploy (Job `deploy` übersprungen), die Pflicht-Checks
  `test`, `ios` und `Bildschirme` laufen normal.

## Supabase: wo das Schema liegt

Das Schema ist SQL im Repo und wird **von Hand im Supabase-SQL-Editor** eingespielt, in dieser Reihenfolge
([README → Daten](../README.md#daten)):

1. `packages/passkey-auth/sql/001_passkey_auth.sql`
2. `packages/offline-sync/sql/offline_sync_guard.sql`
3. `sql/002_training_data.sql`
4. `packages/passkey-auth/sql/003_recovery_codes.sql`
5. `sql/004_push.sql`, `sql/005_push_cron.sql` (Erinnerungen, `pg_cron` und `pg_net`)
6. `sql/006_challenges.sql`, `sql/007_league.sql`, `sql/008_races.sql` (Wettbewerbe, Liga, Rennen)

Alle Skripte sind idempotent. Supabase selbst verbucht davon nur eine Migration (`challenges_daily_competitions_groups`,
eingespielt über die Supabase-Verbindung); welche Skripte in welcher Fassung laufen, steht also nirgends in der
Datenbank. Ein nächster Schritt wäre die Supabase CLI (`supabase/migrations/`, `supabase db push`), mit diesen Dateien
als erster Migration. Das ist ein eigenes Vorhaben, Terraform ändert daran nichts.

## Zugänge

Jedes Modul braucht sein eigenes Token als Umgebungsvariable. Tokens gehören nie ins Repo und nie in eine Datei im
Repo-Ordner.

| Modul | Variable | Rechte |
|---|---|---|
| github | `GITHUB_TOKEN` | lokal `export GITHUB_TOKEN=$(gh auth token)`; braucht Admin am Repo (Rulesets, Environments) |
| github | `TF_VAR_supabase_publishable_key` | `$(gh variable get PUBLIC_SUPABASE_ANON_KEY)`; öffentlich gedacht, steht aber nicht im Repo |
| cloudflare | `CLOUDFLARE_API_TOKEN` | eigener Token, nicht der aus GitHub: *Account · Cloudflare Pages · Edit* und *Account · Workers Scripts · Edit* (für `plan` reicht *Read*) |
| cloudflare | `TF_VAR_cloudflare_account_id` | Account-ID (Dashboard → *Workers & Pages*, rechte Spalte) |
| supabase | `SUPABASE_ACCESS_TOKEN` | Personal Access Token (supabase.com → *Account → Access Tokens*) |
| supabase | `TF_VAR_supabase_database_password` | für ein übernommenes Projekt egal (wird ignoriert); nur beim Anlegen eines neuen Projekts das echte Passwort |

## Secrets: nur in Environments

Kein Secret liegt auf Repo-Ebene. Jedes liegt in den Environments, deren Jobs es brauchen, und jedes Environment
lässt nur bestimmte Branches zu (`infra/github/environments.tf`, `secrets.tf`):

| Environment | Branches | Secrets | Jobs |
|---|---|---|---|
| `production` | `release` | `ASC_*`, `CLOUDFLARE_*`, `LIVE_UPDATE_SIGNING_KEY` | `deploy` (release), `app-store`, `deploy-rate-limiter`, `deploy-race-room` |
| `preview` | alle | `CLOUDFLARE_*`, `LIVE_UPDATE_SIGNING_KEY` (Beta-Schlüssel) | `deploy` (develop, PRs) |
| `testflight` | `develop`, `hotfix/*` | `ASC_*` (optional `IOS_CERT_*`) | `ios` bei Push und *Run workflow* |

Pull Requests und `release` bauen `ios` ohne Environment, also ohne App-Store-Connect-Schlüssel (dort lädt nichts hoch).

**Umzug** (einmalig, in dieser Reihenfolge; GitHub zeigt gespeicherte Secret-Werte nie wieder an, man braucht also
die Originale aus dem Passwort-Manager bzw. legt neue Schlüssel an):

1. `terraform apply` in `infra/github`: legt `testflight` mit seinen Branch-Regeln an. Vorher würde ein Workflow, der
   `environment: testflight` nennt, das Environment ohne Regeln selbst anlegen.
2. Werte setzen mit [`infra/github/scripts/environment-secrets.sh`](../infra/github/scripts/environment-secrets.sh):
   Es fragt jeden fehlenden Wert einmal ab (Tokens verdeckt, Schlüssel als Pfad zur Datei) und setzt ihn in allen
   Environments, die ihn brauchen. `--dry-run` zeigt nur, was fehlt.
3. Diesen PR mergen (die Workflows nennen ihre Environments).
4. Repo-Secrets löschen: `gh secret delete ASC_KEY_P8` usw. Danach zeigt `terraform plan` keine Warnung mehr.

## State

Der State liegt in **HCP Terraform** (Free-Stufe), die Ausführung bleibt lokal: Die Tokens verlassen den eigenen Rechner
nicht, HCP speichert nur den State, verschlüsselt und versioniert, mit Sperre gegen gleichzeitige Läufe. Ein eigenes
Backend braucht es nicht.

Grenzen der Free-Stufe (Stand Dezember 2026, laut
[HashiCorp](https://developer.hashicorp.com/terraform/cloud-docs/overview) und
[IBM-Support](https://www.ibm.com/support/pages/hcp-terraform-limits)):

- bis **500 verwaltete Ressourcen** je Organisation (diese App: rund 25), unbegrenzt viele Mitglieder, aber keine Teams
- **ein** Lauf gleichzeitig (bei lokaler Ausführung unerheblich)
- mindestens die letzten 100 State-Versionen bleiben erhalten, ältere sechs Monate
- keine Kostenschätzung, kein Audit-Log; Policies (Sentinel/OPA) nicht oder nur stark begrenzt
- Der alte Free-Plan endete am 31.03.2026; Organisationen darauf wurden auf die heutige Free-Stufe umgestellt.

Einrichten (einmalig):

1. Terraform aus HashiCorps Tap installieren: `brew tap hashicorp/tap`, dann `brew install hashicorp/tap/terraform`.
   Homebrews eigenes `terraform` bleibt seit dem Lizenzwechsel bei 1.5.7, die Module verlangen mindestens 1.10.
2. Konto auf [app.terraform.io](https://app.terraform.io) und eine Organisation anlegen. Dort *Settings → General →
   Default Execution Mode* auf **Local** stellen, bevor `init` die Workspaces anlegt. Sonst startet `plan` auf den
   Servern von HCP, ohne die Tokens.
3. `terraform login` (legt ein Token in `~/.terraform.d/credentials.tfrc.json` ab, außerhalb des Repos).
4. `export TF_CLOUD_ORGANIZATION=<organisation>`, dann je Modul `terraform init`. Die Workspaces
   `mental-math-github`, `mental-math-cloudflare` und `mental-math-supabase` legt `init` an.

**Alternative ohne HCP:** S3-Backend auf Cloudflare R2 (10 GB frei). Statt des `cloud`-Blocks in `versions.tf`:

```hcl
backend "s3" {
  bucket                      = "terraform-state"
  key                         = "mental-math/github.tfstate"
  region                      = "auto"
  endpoints                   = { s3 = "https://<account-id>.r2.cloudflarestorage.com" }
  use_lockfile                = true
  skip_credentials_validation = true
  skip_region_validation      = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  skip_s3_checksum            = true
  use_path_style              = true
}
```

Zugang über `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` eines R2-API-Tokens (nur dieser Bucket). Nachteile: Bucket,
Versionierung und Zugriffsrechte pflegt man selbst, und R2 verschlüsselt zwar gespeicherte Daten, aber jeder mit dem
Token liest den State im Klartext.

## develop nur per Pull Request (Release-Bot)

`develop` nimmt nur Pull Requests an (nur Merge-Commits), mit grünen Checks `test` (deploy.yml), `ios` (ios.yml) und
`Bildschirme` (visual.yml, so heißt der Job). Nie löschen, nie force-pushen. Das gilt auch für den Rück-Merge
`release` → `develop` nach einem Hotfix: PR mit `release` als Quelle; bei einem Konflikt in `package.json` einen
Branch `merge/release-into-develop` von `develop`, dort mergen und die höhere Version behalten.

Die eine Ausnahme ist `version.yml`, das die Versionsnummer direkt auf `develop` committet. Was GitHub in einem
Nutzer-Repo als Ausnahme zulässt ([Doku](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository),
[REST](https://docs.github.com/en/rest/repos/rules)): Repo-Rollen, GitHub Apps, Deploy-Keys und einzelne Nutzer.
Organisationsrollen und Teams gibt es hier nicht, und der `GITHUB_TOKEN` (App „GitHub Actions“) ist nicht vorgesehen.

| Weg | Für | Gegen |
|---|---|---|
| **GitHub App „Release-Bot“** (gewählt) | Ausnahme genau für diese App; kurzlebige Tokens; ihre Pushes lösen Workflows aus (kein `gh workflow run` mehr) | App einmal anlegen, privater Schlüssel als Secret |
| Deploy-Key mit Schreibrecht | schnell angelegt | Die Ausnahme gilt für *alle* Deploy-Keys mit Schreibrecht (GitHub speichert sie ohne ID), nur Modus „immer“; SSH-Schlüssel im Workflow |
| `version.yml` öffnet einen PR | keine Ausnahme nötig | PRs des `GITHUB_TOKEN` lösen keine Checks aus, der PR bliebe hängen; braucht also doch eine App, und die Versionsnummer käme verzögert |
| Admin-Rolle als Ausnahme | nichts anzulegen | hilft `version.yml` nicht, der `GITHUB_TOKEN` ist kein Admin |

**Release-Bot anlegen** (einmalig, vor dem `apply`) mit
[`infra/github/scripts/release-bot.sh`](../infra/github/scripts/release-bot.sh), über GitHubs
[App-Manifest](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest):

1. Das Skript öffnet GitHubs Seite „Create GitHub App“ mit allen Einstellungen (Name `<repo>-release-bot`, privat,
   ohne Webhook, *Contents: Read and write*). Dort ein Klick.
2. GitHub springt zum Skript zurück (`http://127.0.0.1:8765/callback`). Es setzt die App-ID als Variable
   `RELEASE_BOT_APP_ID` und in `infra/app.yaml` und den privaten Schlüssel direkt als Secret `RELEASE_BOT_PRIVATE_KEY`.
   Der Schlüssel erscheint nirgends und landet in keiner Datei. Klappt der Rücksprung nicht: den Wert `code=…` aus der
   Adresszeile mit `--code` übergeben (innerhalb einer Stunde).
3. Es öffnet die Installationsseite: *Only select repositories* → dieses Repo → *Install*.
4. `infra/app.yaml` committen, dann `terraform apply` in `infra/github`. Bis dahin pusht `version.yml` wie bisher mit
   dem `GITHUB_TOKEN`.

Von Hand geht es ebenso: *GitHub → Settings → Developer settings → GitHub Apps → New GitHub App* mit denselben
Einstellungen, *Install App* nur für dieses Repo, App-ID in `infra/app.yaml` und
`gh variable set RELEASE_BOT_APP_ID --body <app-id>`, *Private keys → Generate*, dann
`gh secret set RELEASE_BOT_PRIVATE_KEY < <datei>.pem` und die Datei löschen.

## Erster Lauf

Bevor Terraform etwas ändern darf, muss es die Wirklichkeit ohne Unterschied beschreiben:

```bash
cd infra/github
```

```bash
terraform init
```

```bash
terraform plan
```

`plan` zeigt Importe und Änderungen zusammen. Für github war das am 2026-12-06
`Plan: 14 to import, 6 to add, 3 to change, 0 to destroy.`: Die 14 Importe übernehmen das Bestehende, die 6 neuen und 3
geänderten Ressourcen sind die neuen Regeln (nur Merge-Commits, Dependabot, `testflight`, develop nur per PR,
Tag-Schutz, SHA-Pinning). Ein `terraform apply` würde beides auf einmal tun. Deshalb in zwei Schritten:

1. **Nur übernehmen** mit `terraform import`, je Eintrag in `imports.tf` (Adresse und ID von dort). Das schreibt nur in
   den State und ändert nichts:

   ```bash
   terraform import github_repository.this Mental-Math
   ```

   ```bash
   terraform import 'github_actions_variable.this["APPLE_TEAM_ID"]' Mental-Math:APPLE_TEAM_ID
   ```

   Nicht `terraform apply -target=…`: `-target` nimmt die Abhängigkeiten mit, bei fast allem also
   `github_repository.this` samt seiner anstehenden Änderungen. In zsh die ID in einer Schleife als `${repo}:…`
   schreiben; `$repo:A…` liest zsh als Pfad-Modifikator.
2. **Ändern**, Regel für Regel, nach den Voraussetzungen in den Abschnitten oben (Secrets-Umzug, Release-Bot vor dem
   develop-Ruleset und dem Tag-Schutz, SHA-Pinning erst nach dem nächsten Release). Einen Teil anwenden:
   `terraform plan -target=… -out=teil.tfplan`, die Ausgabe prüfen, dann `terraform apply teil.tfplan`. Weil fast alles
   vom Repo abhängt, nimmt jedes `-target` dessen Änderung (nur Merge-Commits) mit; die also zuerst entscheiden.

Danach zeigt `plan` „No changes“, und jede Änderung an Regeln oder Einstellungen läuft über einen Pull Request mit
`plan`-Ausgabe.

Stand 2026-12-06: github ist übernommen (14 Ressourcen), angewendet sind nur Merge-Commits und Dependabot; `plan` zeigt
noch `4 to add, 2 to change`. cloudflare und supabase sind noch nicht gegen die Wirklichkeit geprüft: Zeigt `plan` dort
Änderungen an Bestehendem, erst die Beschreibung anpassen, nie die Wirklichkeit.

**Fahrplan für den Rest** (in dieser Reihenfolge; „von Hand“ heißt: braucht Geheimnisse, einen Klick oder eine
Freigabe des Repo-Inhabers):

| # | Schritt | Von Hand | Geprüft durch |
|---|---|---|---|
| 1 | `testflight` mit Branch-Regeln anlegen: `terraform plan -target=github_repository_environment.testflight -target=github_repository_environment_deployment_policy.testflight -out=teil.tfplan`, dann `terraform apply teil.tfplan` | – | Plan genau `3 to add, 0 to change` |
| 2 | `infra/github/scripts/environment-secrets.sh` | 5 Werte: `.p8`-Datei, Key-ID und Issuer-ID (App Store Connect), Account-ID und API-Token (Cloudflare) | Skript meldet alle drei Environments vollständig |
| 3 | `infra/github/scripts/release-bot.sh` | „Create GitHub App“ und „Install“ (nur dieses Repo) | Variable `RELEASE_BOT_APP_ID`, Secret `RELEASE_BOT_PRIVATE_KEY` |
| 4 | `infra/app.yaml` mit der App-ID committen, `terraform plan` | – | nur noch die Warnung „Noch auf Repo-Ebene …“ |
| 5 | Diesen PR nach `develop` mergen (Merge-Commit) | Freigabe | Lauf auf `develop`: `version.yml` pusht als Bot, `ios.yml` lädt mit `testflight` hoch |
| 6 | develop-Ruleset und Tag-Schutz anwenden (gespeicherter Plan wie in 1) | – | Plan genau `1 to add, 1 to change` |
| 7 | Die 5 Repo-Secrets löschen (`gh secret delete …`) | Freigabe, endgültig | `terraform plan` ohne Secret-Warnungen |
| 8 | Nach dem nächsten Release: SHA-Pinning anwenden | – | `plan`: „No changes“ |

`prevent_destroy` schützt Repo, Pages-Projekte, Worker und Supabase-Projekt: Ein `destroy` oder eine Umbenennung,
die Terraform als Löschen versteht, bricht ab.

## Tags und GitHub-Releases

Nach jedem Merge auf `release` setzt [`release-tag.yml`](../.github/workflows/release-tag.yml) das Tag `vX.Y.Z`
(Version aus `package.json`) auf genau diesen Commit und legt ein GitHub-Release mit den Release Notes aus
`src/releases.ts` an (deutsch und englisch). Tags `v*` darf nur der Release-Bot setzen, ändern oder löschen
(Ruleset `version_tags`); der `GITHUB_TOKEN` kann keine Ausnahme von Rulesets bekommen. Der Bot ist derselbe wie für
`version.yml` (siehe develop nur per Pull Request, Release-Bot anlegen); ohne ihn läuft der Workflow nicht.

## Neue App aus dieser Vorlage

1. Repo anlegen (aus diesem als Vorlage oder als Kopie) und den App-Namen im Code ersetzen.
2. `infra/app.yaml` anpassen: GitHub-Owner und Repo, Pages-Projekte und Domains, Worker-Namen, Supabase-Organisation,
   Name und Region. In `infra/*/versions.tf` die Workspace-Namen.
3. `infra/*/imports.tf` löschen: Sie übernehmen nur die Ressourcen dieses Repos. Terraform legt dann alles neu an.
4. `config/live-update-keys.json` mit `npm run local:keys` neu erzeugen (eigene Schlüssel je App).
5. Reihenfolge der Module:
   - **supabase**: `TF_VAR_supabase_database_password` aus dem Passwort-Manager; legt das Projekt an. Dann das SQL
     einspielen.
   - **github**: legt Regeln, Environments und Variablen an. Danach die Secrets mit `gh secret set` (die `check`-Blöcke
     sagen, welche fehlen).
   - **cloudflare**: erst die Worker einmal mit wrangler deployen (die Durable Objects entstehen mit der Migration,
     die Bindings brauchen ihre IDs), dann `terraform apply`. Danach die Function-Variablen setzen und den
     CNAME beim DNS-Anbieter anlegen.
6. App Store Connect (App anlegen, Schlüssel), Umami (neue Website im geteilten Umami) und Apple-Developer-Konto
   bleiben Handarbeit, siehe README.

## Regeln im Überblick

- **Merge-Methode:** nur Merge-Commits, Squash und Rebase sind aus (`infra/github/repository.tf`). Die Commits eines
  PRs bleiben so erhalten, und der Rück-Merge `release` → `develop` nach einem Hotfix ist ohnehin ein Merge-Commit.
