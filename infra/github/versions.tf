terraform {
  required_version = ">= 1.10"

  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.13"
    }
  }

  # State in HCP Terraform (Free), Ausführung lokal: Tokens bleiben auf dem eigenen Rechner, HCP speichert nur den
  # State verschlüsselt. Organisation über TF_CLOUD_ORGANIZATION. Einrichtung und Alternative (R2): docs/INFRA.md → State.
  cloud {
    workspaces {
      name = "mental-math-github"
    }
  }
}
