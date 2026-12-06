# Übernahme der bestehenden Projekte und Worker (einmalig, ändert an Cloudflare nichts).
# Eine neue App aus dieser Vorlage löscht die Datei.
import {
  for_each = local.pages
  to       = cloudflare_pages_project.this[each.key]
  id       = "${var.cloudflare_account_id}/${each.value.project}"
}

import {
  for_each = local.pages
  to       = cloudflare_pages_domain.this[each.key]
  id       = "${var.cloudflare_account_id}/${each.value.project}/${each.value.domain}"
}

import {
  for_each = local.workers
  to       = cloudflare_worker.this[each.key]
  id       = "${var.cloudflare_account_id}/${each.value.name}"
}
