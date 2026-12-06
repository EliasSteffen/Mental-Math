locals {
  app     = yamldecode(file("${path.module}/../app.yaml"))
  pages   = local.app.cloudflare.pages
  workers = local.app.cloudflare.workers
}

# Token: CLOUDFLARE_API_TOKEN (docs/INFRA.md → Zugänge). Für plan reichen Leserechte, für apply
# „Account · Cloudflare Pages · Edit“ und „Account · Workers Scripts · Edit“.
provider "cloudflare" {}
