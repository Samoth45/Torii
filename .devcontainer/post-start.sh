#!/bin/bash
# Runs at every container start (specs D-46). The firewall is off unless TORII_FIREWALL=on,
# which the "Torii (firewall)" configuration (.devcontainer/firewall/) sets.
set -euo pipefail

if [ "${TORII_FIREWALL:-off}" = "on" ]; then
  sudo /usr/local/bin/init-firewall.sh
else
  echo "post-start: firewall off (TORII_FIREWALL=${TORII_FIREWALL:-off})"
fi
