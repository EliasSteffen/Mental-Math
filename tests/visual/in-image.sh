#!/bin/sh
# Läuft im Playwright-Image (von docker.sh gestartet): Abhängigkeiten nur bei geänderter package-lock.json installieren,
# dann die Suite. Ohne Build-Schritte: `dist/` kommt vom Host bzw. aus dem CI-Schritt davor.
set -eu
if ! cmp -s package-lock.json node_modules/.visual-lock 2>/dev/null; then
  npm ci --no-audit --no-fund --ignore-scripts
  cp package-lock.json node_modules/.visual-lock
fi
exec npx playwright test "$@"
