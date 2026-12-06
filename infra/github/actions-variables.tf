# Actions-Variablen (vars.*). Keine Secrets: Sie landen in jedem Build und sind öffentlich.
locals {
  actions_variables = {
    APPLE_TEAM_ID                = local.live_update.appleTeamId
    LIVE_UPDATE_PUBLIC_KEYS      = join(",", local.live_update.production)
    LIVE_UPDATE_BETA_PUBLIC_KEYS = join(",", local.live_update.beta)
    PUBLIC_SUPABASE_URL          = "https://${local.app.supabase.project_ref}.supabase.co"
    PUBLIC_SUPABASE_ANON_KEY     = var.supabase_publishable_key
  }
}

resource "github_actions_variable" "this" {
  for_each = toset(keys(local.actions_variables))

  repository    = github_repository.this.name
  variable_name = each.key
  value         = local.actions_variables[each.key]
}
