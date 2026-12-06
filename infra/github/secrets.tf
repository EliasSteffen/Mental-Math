# Secrets: Terraform kennt nur ihre Namen, nie ihre Werte – weder im Code noch im State. Die Werte setzt man mit
# `gh secret set …` (README → Einmalige Einrichtung, iOS-App). Jeder plan prüft, dass alle erwarteten Secrets da sind.
# Keine Secrets auf Repo-Ebene: Jedes liegt nur in den Environments, deren Jobs es brauchen, und die Environments
# lassen nur bestimmte Branches zu. Optional und deshalb nicht geprüft: IOS_CERT_P12_BASE64, IOS_CERT_PASSWORD
# (eigenes Signier-Zertifikat, ios.yml) – wenn gesetzt, dann in testflight.
locals {
  asc        = ["ASC_ISSUER_ID", "ASC_KEY_ID", "ASC_KEY_P8"]     # App Store Connect API
  cloudflare = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"] # wrangler
  live       = ["LIVE_UPDATE_SIGNING_KEY"]                       # Live-Update, je Kanal ein eigener Schlüssel

  repository_secrets = toset([])

  environment_secrets = {
    production = toset(concat(local.asc, local.cloudflare, local.live)) # release: Website, Worker, App Store, Live-Update
    preview    = toset(concat(local.cloudflare, local.live))            # develop und PRs: Vorschau, Beta-Live-Update
    testflight = toset(local.asc)                                       # develop, hotfix/*: TestFlight-Upload
  }

  # Dürfen nach dem Umzug nicht mehr auf Repo-Ebene liegen (sonst sieht sie jeder Workflow-Lauf)
  moved_to_environments = toset(concat(local.asc, local.cloudflare))
}

# local.repo statt github_repository.this.name: Die Prüfung soll auch laufen, wenn am Repo selbst etwas ansteht
data "github_actions_secrets" "repository" {
  name = local.repo
}

# Über die Environment-Ressourcen: Ein Environment, das erst angelegt wird, liest Terraform nach dem Anlegen
data "github_actions_environment_secrets" "this" {
  for_each = local.environment_secrets

  name = local.repo
  environment = {
    production = github_repository_environment.production.environment
    preview    = github_repository_environment.preview.environment
    testflight = github_repository_environment.testflight.environment
  }[each.key]
}

check "repository_secrets" {
  assert {
    condition     = length(setsubtract(local.repository_secrets, data.github_actions_secrets.repository.secrets[*].name)) == 0
    error_message = "Repo-Secrets fehlen: ${join(", ", setsubtract(local.repository_secrets, data.github_actions_secrets.repository.secrets[*].name))}"
  }
}

check "no_repository_level_secrets" {
  assert {
    condition     = length(setintersection(local.moved_to_environments, data.github_actions_secrets.repository.secrets[*].name)) == 0
    error_message = "Noch auf Repo-Ebene, gehören nur in Environments: ${join(", ", setintersection(local.moved_to_environments, data.github_actions_secrets.repository.secrets[*].name))} (docs/INFRA.md → Secrets)"
  }
}

locals {
  # Fehlende Secrets je Environment. try(…, names): Ein Environment, das Terraform in diesem Lauf nicht gelesen hat, gilt
  # als vollständig. `terraform import` eines einzelnen Environments liest nur dessen Secrets, ein direkter Index auf die
  # anderen bräche den Import ab (Invalid index).
  environment_secrets_missing = {
    for env, names in local.environment_secrets :
    env => sort(setsubtract(names, try(data.github_actions_environment_secrets.this[env].secrets[*].name, names)))
  }
}

check "environment_secrets" {
  assert {
    condition     = alltrue([for names in values(local.environment_secrets_missing) : length(names) == 0])
    error_message = "Environment-Secrets fehlen: ${join("; ", [for env, names in local.environment_secrets_missing : "${env}: ${join(", ", names)}" if length(names) > 0])}"
  }
}
