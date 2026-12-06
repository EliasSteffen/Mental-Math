terraform {
  required_version = ">= 1.10"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.30"
    }
  }

  # Wie infra/github: State in HCP Terraform, Ausführung lokal (docs/INFRA.md → State)
  cloud {
    workspaces {
      name = "mental-math-cloudflare"
    }
  }
}
