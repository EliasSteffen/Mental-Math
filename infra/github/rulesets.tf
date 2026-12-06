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

# develop: nur per Pull Request (nur Merge-Commits) mit grünen Tests, iOS-Build und Screenshot-Tests („Bildschirme“ ist
# der Job aus visual.yml), nie löschen oder force-pushen. Auch der Rück-Merge release → develop läuft als PR.
# Einzige Ausnahme: der Release-Bot (GitHub App), der die Versionsnummer committet (version.yml). Den GITHUB_TOKEN
# erlaubt GitHub nicht als Ausnahme; in einem Nutzer-Repo gehen Repo-Rollen, GitHub Apps, Deploy-Keys und Nutzer.
resource "github_repository_ruleset" "develop" {
  name        = "develop: nur per PR, mit Tests"
  repository  = github_repository.this.name
  target      = "branch"
  enforcement = "active"

  dynamic "bypass_actors" {
    for_each = local.app.github.release_bot_app_id == null ? [] : [local.app.github.release_bot_app_id]
    content {
      actor_type  = "Integration"
      actor_id    = bypass_actors.value
      bypass_mode = "always"
    }
  }

  conditions {
    ref_name {
      include = ["refs/heads/${local.app.github.default_branch}"]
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
        context        = "Bildschirme"
        integration_id = local.github_actions_app_id
      }
    }
  }
}

check "release_bot" {
  assert {
    condition     = local.app.github.release_bot_app_id != null
    error_message = "develop verlangt Pull Requests, aber in infra/app.yaml fehlt release_bot_app_id: version.yml könnte die Versionsnummer nicht pushen. Erst den Release-Bot anlegen (docs/INFRA.md → Release-Bot), dann apply."
  }
}

# Tags v*: setzt nur der Release-Bot (release-tag.yml, nach jedem Merge auf release). Niemand sonst legt sie an,
# verschiebt oder löscht sie, auch nicht von Hand. Ohne eingetragenen Bot (infra/app.yaml) gäbe es gar keine.
resource "github_repository_ruleset" "version_tags" {
  name        = "Tags v*: nur der Release-Bot"
  repository  = github_repository.this.name
  target      = "tag"
  enforcement = "active"

  dynamic "bypass_actors" {
    for_each = try(local.app.github.release_bot_app_id, null) == null ? [] : [local.app.github.release_bot_app_id]
    content {
      actor_type  = "Integration"
      actor_id    = bypass_actors.value
      bypass_mode = "always"
    }
  }

  conditions {
    ref_name {
      include = ["refs/tags/v*"]
      exclude = []
    }
  }

  rules {
    creation = true
    update   = true
    deletion = true
  }
}
