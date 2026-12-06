terraform {
  required_version = ">= 1.10"

  required_providers {
    supabase = {
      source  = "supabase/supabase"
      version = "~> 1.11"
    }
  }

  # Wie infra/github: State in HCP Terraform, Ausführung lokal (docs/INFRA.md → State)
  cloud {
    workspaces {
      name = "mental-math-supabase"
    }
  }
}
