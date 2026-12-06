# Torii dev container (specs D-46): the reference development environment (Linux, like CI).
# Base image: node:26.14.0-trixie (= tag 26-trixie, Debian 13), pinned by tag and multi-arch index digest.
# Digest read on Docker Hub on 05/12/2026 (image rebuilt on 04/12/2026 23:40 UTC).
FROM node:26.14.0-trixie@sha256:7cac8c49096be811e6fd4b965ace0998580f863837b09ad882cc236c461ac48a

# pnpm 12: stable line published under the `latest-12` dist-tag (specs 0.1).
ARG PNPM_VERSION=12.26.0

# Runtimes run in UTC (specs 0.1, postgres.js 4).
ENV TZ=UTC \
    DEVCONTAINER=true \
    NEXT_TELEMETRY_DISABLED=1 \
    STORYBOOK_DISABLE_TELEMETRY=1 \
    TURBO_TELEMETRY_DISABLED=1

# System tools, firewall tools (used only when TORII_FIREWALL=on) and GitHub CLI (official apt repository).
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      sudo less procps git curl ca-certificates gnupg jq ripgrep \
      iptables ipset iproute2 dnsutils aggregate \
 && mkdir -p -m 755 /etc/apt/keyrings \
 && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /etc/apt/keyrings/githubcli-archive-keyring.gpg \
 && chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends gh \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@${PNPM_VERSION} && pnpm --version

# System libraries of Chromium for the Playwright end-to-end tests (T-110). Same version as
# @playwright/test in the lockfile (specs 0.1). The browser itself is downloaded by post-create.sh.
ARG PLAYWRIGHT_VERSION=1.65.2
RUN npx -y playwright@${PLAYWRIGHT_VERSION} install-deps chromium \
 && rm -rf /var/lib/apt/lists/* /root/.npm

# Root helpers. The non-root user may run exactly these two scripts with sudo, nothing else.
COPY init-firewall.sh fix-volume-owners.sh /usr/local/bin/
COPY allowed-domains.txt /usr/local/etc/torii/allowed-domains.txt
RUN chmod 755 /usr/local/bin/init-firewall.sh /usr/local/bin/fix-volume-owners.sh \
 && chmod 644 /usr/local/etc/torii/allowed-domains.txt \
 && printf '%s\n' \
      'node ALL=(root) NOPASSWD: /usr/local/bin/init-firewall.sh' \
      'node ALL=(root) NOPASSWD: /usr/local/bin/fix-volume-owners.sh' \
      > /etc/sudoers.d/torii \
 && chmod 0440 /etc/sudoers.d/torii

# Mount points of the named volumes, created with the right owner so new volumes inherit it.
RUN mkdir -p /home/node/.claude /home/node/.config/gh /home/node/.local/bin /commandhistory \
 && chown -R node:node /home/node /commandhistory

USER node

# Claude Code: native installer (recommended by the Claude Code docs), installed for the non-root
# user so that its background auto-update can write to ~/.local/share/claude. Not pinned.
RUN curl -fsSL https://claude.ai/install.sh | bash
ENV PATH=/home/node/.local/bin:$PATH \
    HISTFILE=/commandhistory/.bash_history \
    PROMPT_COMMAND="history -a"
