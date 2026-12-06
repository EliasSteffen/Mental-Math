# Secrets: Terraform kennt nur ihre Namen, nie ihre Werte – weder im Code noch im State. Die Werte setzt man mit
# `gh secret set …` (README → Einmalige Einrichtung, iOS-App). Jeder plan prüft, dass alle erwarteten Secrets da sind.
locals {
  repository_secrets = toset([
    "ASC_ISSUER_ID",         # App Store Connect API (ios.yml, app-store.yml)
    "ASC_KEY_ID",            #
    "ASC_KEY_P8",            #
    "CLOUDFLARE_ACCOUNT_ID", # wrangler (deploy*.yml)
    "CLOUDFLARE_API_TOKEN",  #
  ])
  # Optional, deshalb nicht geprüft: IOS_CERT_P12_BASE64, IOS_CERT_PASSWORD (eigenes Signier-Zertifikat, ios.yml)

  environment_secrets = {
    production = toset(["LIVE_UPDATE_SIGNING_KEY"]) # Live-Update Kanal production (release)
    preview    = toset(["LIVE_UPDATE_SIGNING_KEY"]) # Live-Update Kanal beta (develop)
  }
}

# local.repo statt github_repository.this.name: Die Prüfung soll auch laufen, wenn am Repo selbst etwas ansteht
data "github_actions_secrets" "repository" {
  name = local.repo
}

data "github_actions_environment_secrets" "this" {
  for_each = local.environment_secrets

  name        = local.repo
  environment = each.key
}

check "repository_secrets" {
  assert {
    condition     = length(setsubtract(local.repository_secrets, data.github_actions_secrets.repository.secrets[*].name)) == 0
    error_message = "Repo-Secrets fehlen: ${join(", ", setsubtract(local.repository_secrets, data.github_actions_secrets.repository.secrets[*].name))}"
  }
}

check "environment_secrets" {
  assert {
    condition = alltrue([
      for env, names in local.environment_secrets :
      length(setsubtract(names, data.github_actions_environment_secrets.this[env].secrets[*].name)) == 0
    ])
    error_message = "Environment-Secrets fehlen: ${join("; ", [for env, names in local.environment_secrets : "${env}: ${join(", ", setsubtract(names, data.github_actions_environment_secrets.this[env].secrets[*].name))}" if length(setsubtract(names, data.github_actions_environment_secrets.this[env].secrets[*].name)) > 0])}"
  }
}
