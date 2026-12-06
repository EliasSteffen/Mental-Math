# Übernahme des bestehenden Repos in Terraform (einmalig, ändert an GitHub nichts). Nach dem ersten apply sind diese
# Blöcke wirkungslos und dürfen bleiben. Eine neue App aus dieser Vorlage löscht die Datei: Dort legt Terraform alles an.
import {
  to = github_repository.this
  id = local.repo
}

import {
  to = github_branch_default.this
  id = local.repo
}

import {
  to = github_actions_repository_permissions.this
  id = local.repo
}

import {
  to = github_workflow_repository_permissions.this
  id = local.repo
}

import {
  to = github_repository_ruleset.release
  id = "${local.repo}:26401624"
}

import {
  to = github_repository_ruleset.develop
  id = "${local.repo}:26543866"
}

import {
  to = github_repository_environment.production
  id = "${local.repo}:production"
}

import {
  to = github_repository_environment_deployment_policy.production_release
  id = "${local.repo}:production:65506612"
}

import {
  to = github_repository_environment.preview
  id = "${local.repo}:preview"
}

import {
  for_each = toset(keys(local.actions_variables))
  to       = github_actions_variable.this[each.key]
  id       = "${local.repo}:${each.key}"
}
