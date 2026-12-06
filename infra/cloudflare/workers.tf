# Die Worker selbst (Name, keine *.workers.dev-Adresse). Ihren Code, die Durable-Object-Klassen und deren Migrationen
# deployt wrangler aus workers/*/wrangler.toml (deploy-rate-limiter.yml, deploy-race-room.yml), nicht Terraform.
# Routen gibt es keine: Erreichbar sind die Durable Objects nur über die Bindings der Pages-Projekte (pages.tf).
resource "cloudflare_worker" "this" {
  for_each = local.workers

  account_id = var.cloudflare_account_id
  name       = each.value.name

  # workers_dev = false in wrangler.toml
  subdomain = {
    enabled = false
  }

  lifecycle {
    prevent_destroy = true
  }
}

locals {
  # Bindings der Pages Functions an die Durable Objects, z. B. RATE_LIMITER → mental-math-rate-limiter_RateLimiter.
  # Die Namespace-ID liest Terraform aus dem Worker, sie steht nirgends von Hand.
  durable_object_bindings = {
    for key, w in local.workers : w.binding => {
      namespace_id = one([
        for d in cloudflare_worker.this[key].references.durable_objects : d.namespace_id
        if d.namespace_name == "${w.name}_${w.class}"
      ])
    }
  }
}
