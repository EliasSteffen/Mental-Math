#!/bin/sh
# Startet die Screenshot-Tests im Playwright-Docker-Image (gleiche Schriften wie in CI). Referenzbilder entstehen nur hier.
#   sh tests/visual/docker.sh                          vergleichen
#   sh tests/visual/docker.sh --update-snapshots       Referenzbilder neu schreiben
# `dist/` muss vorher mit `npm run build:visual` gebaut sein (npm run test:visual tut das). Das Image-Tag folgt der
# gepinnten Version von @playwright/test; die Linux-node_modules liegen in einem Docker-Volume, nie im Arbeitsordner.
set -eu
cd "$(dirname "$0")/../.."
VERSION=$(node -p "require('./package.json').devDependencies['@playwright/test']")
IMAGE="mcr.microsoft.com/playwright:v${VERSION}-noble"
# CI läuft auf x86-64; die Bilder entstehen auch hier dort (auf Apple-Silicon emuliert, dafür ohne Abweichungen)
PLATFORM="${VISUAL_PLATFORM:-linux/amd64}"
exec docker run --rm --init --ipc=host --platform "$PLATFORM" \
  -e CI=1 -e VISUAL_SET="${VISUAL_SET:-default}" -e VISUAL_WORKERS="${VISUAL_WORKERS:-4}" \
  -v "$PWD:/work" -v mm-visual-node-modules:/work/node_modules -w /work \
  "$IMAGE" sh tests/visual/in-image.sh "$@"
