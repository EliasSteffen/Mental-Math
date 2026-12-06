# Pages-Projekte: mental-math (Produktion, Git-Branch release) und mental-math-preview (develop). Deployt wird per
# wrangler aus deploy.yml; Terraform beschreibt Projekt, Produktions-Branch, Domain und Durable-Object-Bindings.
#
# Nicht in Terraform: die Variablen und Secrets der Functions (SUPABASE_*, AUTH_*, UMAMI_*, GOOGLE_API_KEY, …).
# Ihre Werte gehören nicht ins öffentliche Repo (Secrets, Umami-Adresse), und Terraform würde sie in den State
# schreiben. ignore_changes sorgt dafür, dass plan/apply sie nie anfasst; gepflegt werden sie im Dashboard oder mit
# `npx wrangler pages secret put` (README → Einmalige Einrichtung der Vorschau). Welche es gibt: docs/INFRA.md.
resource "cloudflare_pages_project" "this" {
  for_each = local.pages

  account_id        = var.cloudflare_account_id
  name              = each.value.project
  production_branch = each.value.branch

  # Nur Produktion beschrieben; die Preview-Umgebung (PR-Vorschauen) bleibt, wie sie ist (computed).
  deployment_configs = {
    production = {
      durable_object_namespaces = local.durable_object_bindings
    }
  }

  lifecycle {
    prevent_destroy = true
    ignore_changes = [
      deployment_configs.production.env_vars,
      deployment_configs.preview.env_vars,
    ]
  }
}

# Eigene Domains. Der DNS-Eintrag (CNAME auf <projekt>.pages.dev) liegt bei Strato, nicht bei Cloudflare.
resource "cloudflare_pages_domain" "this" {
  for_each = local.pages

  account_id   = var.cloudflare_account_id
  project_name = cloudflare_pages_project.this[each.key].name
  name         = each.value.domain
}
