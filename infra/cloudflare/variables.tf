# Kein Geheimnis, steht aber bisher nur als GitHub-Secret CLOUDFLARE_ACCOUNT_ID: export TF_VAR_cloudflare_account_id=…
variable "cloudflare_account_id" {
  description = "Cloudflare-Account-ID (Dashboard → Workers & Pages, rechte Spalte)"
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{32}$", var.cloudflare_account_id))
    error_message = "Erwartet 32 Hex-Zeichen."
  }
}
