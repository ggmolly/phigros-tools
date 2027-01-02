#!/usr/bin/env bash
# Builds the gallery and sends it to ui.phigros.tools
set -euo pipefail
cd "$(dirname "$0")/.."
bun run gallery:build
rsync -az --delete gallery/dist/ illustrious:/srv/phigros-tools/ui/
