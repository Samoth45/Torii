#!/bin/bash
# Runs once, after the container is created (specs D-46).
set -euo pipefail

sudo /usr/local/bin/fix-volume-owners.sh "$PWD/node_modules"

if [ -f package.json ]; then
  pnpm install
else
  echo "post-create: no package.json yet, skipping pnpm install"
fi
