# Der Provider verlangt das Datenbank-Passwort, kann es aber nicht auslesen. Für ein übernommenes Projekt ignoriert
# Terraform den Wert (ignore_changes in project.tf): Er landet weder in der API noch im State, für plan genügt jeder
# Wert. Nur wenn Terraform ein Projekt neu anlegt (neue App), wird er zum Passwort – dann aus dem Passwort-Manager:
#   export TF_VAR_supabase_database_password=…
variable "supabase_database_password" {
  description = "Datenbank-Passwort; zählt nur beim Anlegen eines neuen Projekts"
  type        = string
  sensitive   = true
}
