#!/bin/bash
# Gives the named volumes of the dev container to the `node` user (specs D-46).
# Runs as root through sudo; the only accepted argument is the workspace node_modules mount point.
set -euo pipefail

for dir in /home/node/.claude /home/node/.config/gh /home/node/.local/share/pnpm/store /commandhistory; do
  chown node:node "$dir"
done

if [ "$#" -eq 1 ]; then
  target="$1"
  if [[ "$target" != /*/node_modules ]] || ! mountpoint -q "$target"; then
    echo "fix-volume-owners: refusing '$target' (expected the node_modules volume mount point)" >&2
    exit 1
  fi
  chown node:node "$target"
fi
