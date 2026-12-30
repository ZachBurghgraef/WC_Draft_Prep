# syntax=docker/dockerfile:1
# Battle Server: the pinned pokemon-showdown package with our overlay copied in (ADR 0003).
# Build context: services/showdown. Base images are multi-arch, so building on the Arm VM gives
# a linux/arm64 image.
#
# The overlay so far: config/config.js and the roster login filter (ADR 0007), which asks the API
# at WCD_API_URL, with WCD_BATTLE_SERVER_KEY, whether each login holds a Coach Slot; and
# wcd-privacy.js, which keeps players' information on this server (ADR 0013). config/custom-formats.js
# is the Match format, and wcd-league-battles.js checks its Teams and sends finished Battles to the API.
# wcd-league-api.js is how both plugins reach the API.

FROM node:22-slim

ENV NODE_ENV=production
WORKDIR /srv/wcd-showdown

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# The overlay: copy our files into the installed server. Showdown loads every .js file in
# dist/server/chat-plugins/ as a chat plugin, and the whole folder is copied, so a new plugin needs
# no change here. tests/overlay.ts does the same.
COPY config/config.js node_modules/pokemon-showdown/config/config.js
COPY config/custom-formats.js node_modules/pokemon-showdown/dist/config/custom-formats.js
COPY chat-plugins/ node_modules/pokemon-showdown/dist/server/chat-plugins/

WORKDIR /srv/wcd-showdown/node_modules/pokemon-showdown
# Showdown writes chat-plugin state here and logs under logs/ (a volume in deploy/compose.yaml).
RUN mkdir -p config/chat-plugins logs \
  && chown -R node:node config logs databases
USER node

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8000/showdown/info').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# The npm package ships prebuilt in dist/, so skip Showdown's build step on start.
CMD ["./pokemon-showdown", "start", "--skip-build"]
