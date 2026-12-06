locals {
  app = yamldecode(file("${path.module}/../app.yaml"))
}

# Token: SUPABASE_ACCESS_TOKEN (Personal Access Token, supabase.com → Account → Access Tokens; docs/INFRA.md → Zugänge)
provider "supabase" {}
