# production: Deploy der Website und Live-Update für alle, nur vom Branch release (deploy.yml)
resource "github_repository_environment" "production" {
  repository        = github_repository.this.name
  environment       = "production"
  can_admins_bypass = true

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "production_release" {
  repository     = github_repository.this.name
  environment    = github_repository_environment.production.environment
  branch_pattern = local.app.github.release_branch
}

# preview: Vorschau-Deploys (develop, Pull Requests) und Beta-Live-Update, ohne Branch-Regel
resource "github_repository_environment" "preview" {
  repository        = github_repository.this.name
  environment       = "preview"
  can_admins_bypass = true
}

# testflight: Upload zu TestFlight (ios.yml) nur von develop und hotfix/*. Hält die App-Store-Connect-Schlüssel, damit
# Pull Requests und andere Branches sie nicht sehen.
resource "github_repository_environment" "testflight" {
  repository        = github_repository.this.name
  environment       = "testflight"
  can_admins_bypass = true

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "testflight" {
  for_each = toset([local.app.github.default_branch, "hotfix/*"])

  repository     = github_repository.this.name
  environment    = github_repository_environment.testflight.environment
  branch_pattern = each.key
}
