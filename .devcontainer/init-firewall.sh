#!/bin/bash
# Outbound firewall of the dev container (specs D-46), adapted from the reference
# .devcontainer/init-firewall.sh of Claude Code. Default policy DROP, allowlist only.
# Runs as root through sudo, only when TORII_FIREWALL=on (see post-start.sh), and needs the
# NET_ADMIN and NET_RAW capabilities given by the "Torii (firewall)" configuration.
# Limits: IPv4 only; host names are resolved once, at start (restart the container if a CDN moves).
set -euo pipefail
IFS=$'\n\t'

ALLOWED_DOMAINS_FILE=/usr/local/etc/torii/allowed-domains.txt

if ! iptables -L -n >/dev/null 2>&1; then
  echo "init-firewall: iptables is not usable. Open the container with the 'Torii (firewall)'" \
       "configuration (.devcontainer/firewall/), which adds NET_ADMIN and NET_RAW." >&2
  exit 1
fi

# Keep Docker's embedded DNS rules (127.0.0.11) across the flush.
DOCKER_DNS_RULES=$(iptables-save -t nat | grep "127\.0\.0\.11" || true)

iptables -F
iptables -X
iptables -t nat -F
iptables -t nat -X
iptables -t mangle -F
iptables -t mangle -X
ipset destroy allowed-domains 2>/dev/null || true

if [ -n "$DOCKER_DNS_RULES" ]; then
  iptables -t nat -N DOCKER_OUTPUT 2>/dev/null || true
  iptables -t nat -N DOCKER_POSTROUTING 2>/dev/null || true
  echo "$DOCKER_DNS_RULES" | xargs -L 1 iptables -t nat
fi

# DNS, SSH (git over ssh) and loopback, before any restriction.
iptables -A OUTPUT -p udp --dport 53 -j ACCEPT
iptables -A INPUT -p udp --sport 53 -j ACCEPT
iptables -A OUTPUT -p tcp --dport 22 -j ACCEPT
iptables -A INPUT -p tcp --sport 22 -m state --state ESTABLISHED -j ACCEPT
iptables -A INPUT -i lo -j ACCEPT
iptables -A OUTPUT -o lo -j ACCEPT

ipset create allowed-domains hash:net

# GitHub ranges (web, api, git).
echo "init-firewall: fetching GitHub ranges"
gh_ranges=$(curl -fsS --max-time 15 https://api.github.com/meta)
if ! echo "$gh_ranges" | jq -e '.web and .api and .git' >/dev/null; then
  echo "init-firewall: unexpected answer from api.github.com/meta" >&2
  exit 1
fi
while read -r cidr; do
  if [[ ! "$cidr" =~ ^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}/[0-9]{1,2}$ ]]; then
    echo "init-firewall: invalid CIDR from GitHub: $cidr" >&2
    exit 1
  fi
  ipset add allowed-domains "$cidr" -exist
done < <(echo "$gh_ranges" | jq -r '(.web + .api + .git)[]' | grep -v ':' | aggregate -q)

# Host names of the allowlist.
while read -r domain; do
  domain="${domain%%#*}"
  domain="${domain//[[:space:]]/}"
  [ -z "$domain" ] && continue
  ips=$(dig +short A "$domain" | grep -E '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' || true)
  if [ -z "$ips" ]; then
    echo "init-firewall: cannot resolve $domain" >&2
    exit 1
  fi
  while read -r ip; do
    ipset add allowed-domains "$ip" -exist
  done <<< "$ips"
done < "$ALLOWED_DOMAINS_FILE"

# Docker host (T-105): published ports of docker compose and Testcontainers.
docker_host_ip=$(getent ahostsv4 host.docker.internal | awk '{print $1; exit}')
if [ -n "$docker_host_ip" ]; then
  ipset add allowed-domains "$docker_host_ip" -exist
else
  echo "init-firewall: cannot resolve host.docker.internal" >&2
fi

# Host network (VS Code server forwarding, Docker host).
host_ip=$(ip route | awk '/default/ {print $3; exit}')
if [ -z "$host_ip" ]; then
  echo "init-firewall: cannot detect the host IP" >&2
  exit 1
fi
host_network=$(echo "$host_ip" | sed 's/\.[0-9]*$/.0\/24/')
iptables -A INPUT -s "$host_network" -j ACCEPT
iptables -A OUTPUT -d "$host_network" -j ACCEPT

iptables -P INPUT DROP
iptables -P FORWARD DROP
iptables -P OUTPUT DROP

iptables -A INPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
iptables -A OUTPUT -m state --state ESTABLISHED,RELATED -j ACCEPT
iptables -A OUTPUT -m set --match-set allowed-domains dst -j ACCEPT
iptables -A OUTPUT -j REJECT --reject-with icmp-admin-prohibited

# Self-check: a host outside the list must be blocked, GitHub must work.
if curl -fsS --connect-timeout 5 https://example.com >/dev/null 2>&1; then
  echo "init-firewall: example.com is reachable, the firewall is not effective" >&2
  exit 1
fi
if ! curl -fsS --connect-timeout 5 https://api.github.com/zen >/dev/null 2>&1; then
  echo "init-firewall: api.github.com is not reachable" >&2
  exit 1
fi
echo "init-firewall: active (allowlist: $ALLOWED_DOMAINS_FILE)"
