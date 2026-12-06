# Das Supabase-Projekt (EU, Irland). Konten, Trainingsdaten, Ranglisten und Push-Abos liegen hier; Produktion und
# develop-Vorschau teilen es (README → Einmalige Einrichtung der Vorschau).
#
# Nicht in Terraform: Schema, RLS, Funktionen und Cron-Jobs. Sie sind SQL im Repo (sql/, packages/*/sql/) und werden
# im SQL-Editor eingespielt (README → Daten); docs/INFRA.md → Supabase.
resource "supabase_project" "this" {
  organization_id   = local.app.supabase.organization_id
  name              = local.app.supabase.name
  region            = local.app.supabase.region
  database_password = var.supabase_database_password

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [database_password]
  }
}
