locals {
  # App „GitHub Actions“: Nur Checks dieser App zählen, ein gleichnamiger Status von anderswo nicht
  github_actions_app_id = 15368
}

# release ist, was live ist: nur per Pull Request (nur Merge-Commits), nie löschen oder force-pushen, und erst mergen,
# wenn Tests, iOS-Build und das Release-Gate (TestFlight-Build desselben Codes, release-gate.yml) grün sind.
# Hinweis: Die API kennt am Pull-Request-Regelwerk zusätzlich require_extra_approval_for_unattributed_changes (heute
# true); der Provider bildet das noch nicht ab. Ein apply, das diese Regel ändert, sollte das danach prüfen.
resource "github_repository_ruleset" "release" {
  name        = "release: nur per PR, mit Release-Gate"
  repository  = github_repository.this.name
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["refs/heads/${local.app.github.release_branch}"]
      exclude = []
    }
  }

  rules {
    deletion         = true
    non_fast_forward = true

    pull_request {
      allowed_merge_methods             = ["merge"]
      dismiss_stale_reviews_on_push     = false
      require_code_owner_review         = false
      require_last_push_approval        = false
      required_approving_review_count   = 0
      required_review_thread_resolution = false
    }

    required_status_checks {
      do_not_enforce_on_create             = false
      strict_required_status_checks_policy = false

      required_check {
        context        = "test"
        integration_id = local.github_actions_app_id
      }
      required_check {
        context        = "ios"
        integration_id = local.github_actions_app_id
      }
      required_check {
        context        = "iOS-Build desselben Codes"
        integration_id = local.github_actions_app_id
      }
    }
  }
}

# develop: nie löschen, nie force-pushen. Direkte Pushes bleiben erlaubt (version.yml committet die Versionsnummer).
resource "github_repository_ruleset" "develop" {
  name        = "develop: kein Löschen, kein Force-Push"
  repository  = github_repository.this.name
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["refs/heads/${local.app.github.default_branch}"]
      exclude = []
    }
  }

  rules {
    deletion         = true
    non_fast_forward = true
  }
}
