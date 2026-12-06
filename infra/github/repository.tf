# Das Repo selbst. prevent_destroy: Terraform darf es nie löschen, auch nicht aus Versehen per destroy.
resource "github_repository" "this" {
  name        = local.repo
  description = null
  visibility  = "public"

  has_issues      = false
  has_projects    = false
  has_wiki        = false
  has_discussions = false
  is_template     = false

  # Merge-Methoden: nur Merge-Commits, wie bisher auf release und develop. Die Commits eines PRs bleiben erhalten, und
  # release → develop (Rück-Merge nach Hotfixes) braucht ohnehin einen Merge-Commit. Squash und Rebase sind aus.
  allow_merge_commit          = true
  allow_squash_merge          = false
  allow_rebase_merge          = false
  allow_auto_merge            = true
  allow_update_branch         = false
  delete_branch_on_merge      = true
  merge_commit_title          = "MERGE_MESSAGE"
  merge_commit_message        = "PR_TITLE"
  squash_merge_commit_title   = "COMMIT_OR_PR_TITLE"
  squash_merge_commit_message = "COMMIT_MESSAGES"
  web_commit_signoff_required = false

  lifecycle {
    prevent_destroy = true
  }
}

# Neue Arbeit und neue PRs zielen auf develop; release ist, was live ist (README → Branches, Vorschau & Release)
resource "github_branch_default" "this" {
  repository = github_repository.this.name
  branch     = local.app.github.default_branch
}

# Actions an, alle Actions erlaubt, aber nur auf Commit-SHAs gepinnt (ein Tag wie @v4 kann sich unbemerkt ändern).
# Dependabot hält die SHAs aktuell (.github/dependabot.yml).
resource "github_actions_repository_permissions" "this" {
  repository           = github_repository.this.name
  enabled              = true
  allowed_actions      = "all"
  sha_pinning_required = true
}

# Dependabot: Warnungen zu verwundbaren Abhängigkeiten und sofortige Sicherheits-Updates als Pull Request
resource "github_repository_vulnerability_alerts" "this" {
  repository = github_repository.this.name
  enabled    = true
}

resource "github_repository_dependabot_security_updates" "this" {
  repository = github_repository.this.name
  enabled    = true

  depends_on = [github_repository_vulnerability_alerts.this]
}

# GITHUB_TOKEN standardmäßig nur lesend; Workflows fordern mehr per permissions: an. Actions dürfen keine PRs freigeben.
resource "github_workflow_repository_permissions" "this" {
  repository                       = github_repository.this.name
  default_workflow_permissions     = "read"
  can_approve_pull_request_reviews = false
}
