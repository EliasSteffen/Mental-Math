# Supabase-Publishable-Key (sb_publishable_…): öffentlich gedacht, er steckt in jedem Web-Build. Er stand bisher aber
# nicht im Repo, deshalb kommt der Wert von außen:
#   export TF_VAR_supabase_publishable_key=$(gh variable get PUBLIC_SUPABASE_ANON_KEY)
# Nicht sensitive: Eine solche Markierung allein ließe plan eine Änderung an der Variable melden. Unveränderte
# Variablen erscheinen in plan-Ausgaben ohnehin nicht.
variable "supabase_publishable_key" {
  description = "Wert der Actions-Variable PUBLIC_SUPABASE_ANON_KEY (Supabase-Publishable-Key)"
  type        = string

  validation {
    condition     = startswith(var.supabase_publishable_key, "sb_publishable_")
    error_message = "Erwartet einen Supabase-Publishable-Key (sb_publishable_…), nie den Secret- oder Service-Role-Key."
  }
}
