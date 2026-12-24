# syntax=docker/dockerfile:1
# API: FastAPI + the Pokémon knowledge graph.
# Build context: the repo root (the graph is built from the web app's Showdown data export), so
# build with `docker build -f services/api/Dockerfile .`; the ignore list is
# services/api/Dockerfile.dockerignore. Base images are multi-arch, so building on the Arm VM
# gives a linux/arm64 image.

# 1. Export Showdown's data with the web app's pinned @pkmn packages (ADR 0001).
FROM node:22-slim AS dex
WORKDIR /repo/apps/web
COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci
COPY apps/web/ ./
# Writes /repo/services/api/data/dex.json.
RUN npm run export-dex

# 2. The API itself.
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    PATH="/app/.venv/bin:$PATH"
WORKDIR /app

# Dependencies first, so code changes don't reinstall them.
COPY services/api/pyproject.toml services/api/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY services/api/src ./src
RUN uv sync --locked --no-dev

# load_dex() reads data/dex.json next to src/.
COPY --from=dex /repo/services/api/data/dex.json ./data/dex.json

RUN useradd --system --uid 10001 --no-create-home wcd \
  && mkdir -p /var/lib/wcd && chown wcd /var/lib/wcd
# League access data (SQLite) lives here; deploy/compose.yaml mounts a volume over it.
USER wcd

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)"]

# Caddy is the only proxy in front, on the Docker network, so trust its forwarded headers.
# No access log: it would keep Coaches' network addresses, invite tokens and Showdown names.
CMD ["uvicorn", "wcd_api.main:app", "--host", "0.0.0.0", "--port", "8000", \
     "--proxy-headers", "--forwarded-allow-ips", "*", "--no-access-log"]
