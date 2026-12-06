locals {
  app  = yamldecode(file("${path.module}/../app.yaml"))
  repo = local.app.github.repository

  # Öffentliche Schlüssel der Live-Updates und Apple-Team-ID: dieselbe Datei geht in jeden lokalen Build
  # (scripts/local-release.ts). So stehen die Werte nur an einer Stelle.
  live_update = jsondecode(file("${path.module}/../../config/live-update-keys.json"))
}

# Token: GITHUB_TOKEN, lokal z. B. `export GITHUB_TOKEN=$(gh auth token)` (docs/INFRA.md → Zugänge)
provider "github" {
  owner = local.app.github.owner
}
