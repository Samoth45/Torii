# V-10 : image de vérification (Linux, au plus près de la CI). Jetable.
# node:26.14.0-trixie = tag « 26 » (Debian 13) au 04/12/2026, épinglé par digest.
FROM node:26.14.0-trixie@sha256:6d0ae40489ede3f88e546051a5cfb39e4f84390909f8966590da1956b37ad65c

# pnpm 12 : ligne stable publiée sous le tag `latest-12` (12.26.0 au 04/12/2026 ; 12.27.0 est sous `next-12`).
RUN npm install -g pnpm@12.26.0 && pnpm -v

# Chromium pour Playwright (navigateur de @vitest/browser-playwright, utilisé par @storybook/addon-vitest).
# Même version de Playwright que dans le workspace, sinon le binaire attendu n'est pas le bon.
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx -y playwright@1.65.2 install --with-deps chromium

ENV CI=true NEXT_TELEMETRY_DISABLED=1 STORYBOOK_DISABLE_TELEMETRY=1
WORKDIR /work
