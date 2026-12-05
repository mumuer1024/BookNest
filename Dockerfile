# syntax=docker/dockerfile:1

ARG ZLIB_VERSION=""

FROM debian:bookworm-slim AS zlib-fetcher
ARG ZLIB_VERSION
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /tmp/zlib
COPY zlib-version.json /tmp/zlib-version.json
RUN set -eux; \
    VER="${ZLIB_VERSION}"; \
    if [ -z "${VER}" ]; then \
      VER="$(grep -o '"version"[[:space:]]*:[[:space:]]*"[^"]*"' /tmp/zlib-version.json | cut -d'"' -f4)"; \
    fi; \
    test -n "${VER}"; \
    case "${TARGETARCH}" in \
      amd64) ZLIB_ARCH="x86_64" ;; \
      arm64) ZLIB_ARCH="arm64" ;; \
      *) echo "Unsupported arch: ${TARGETARCH}" && exit 1 ;; \
    esac; \
    TARBALL="zlib_${VER}_linux_${ZLIB_ARCH}.tar.gz"; \
    curl -fsSL "https://github.com/heartleo/zlib/releases/download/v${VER}/${TARBALL}" -o "${TARBALL}"; \
    curl -fsSL "https://github.com/heartleo/zlib/releases/download/v${VER}/checksums.txt" -o checksums.txt; \
    grep " ${TARBALL}\$" checksums.txt | sha256sum -c -; \
    tar -xzf "${TARBALL}" zlib; \
    chmod 0755 zlib

FROM node:24-bookworm-slim AS web-builder
WORKDIR /build/web
COPY web/package.json web/package-lock.json* ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:24-bookworm-slim AS server-builder
WORKDIR /build/server
COPY server/package.json server/package-lock.json* ./
RUN npm ci
COPY server/ ./
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends tini ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN groupadd --system --gid 1001 booknest && useradd --system --uid 1001 --gid booknest --create-home booknest

WORKDIR /app
COPY --from=zlib-fetcher /tmp/zlib/zlib /usr/local/bin/zlib
COPY THIRD_PARTY_NOTICES.md /app/THIRD_PARTY_NOTICES.md
COPY --from=web-builder /build/web/dist /app/web/dist
COPY --from=server-builder /build/server/package.json /app/server/package.json
COPY --from=server-builder /build/server/node_modules /app/server/node_modules
COPY --from=server-builder /build/server/dist /app/server/dist

RUN mkdir -p /data/app /data/zlib-home/.config/zlib /data/downloads/.staging /data/cache/covers \
    && chown -R booknest:booknest /app /data

USER booknest
WORKDIR /app/server

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    BOOKNEST_DATA_DIR=/data \
    HOME=/data/zlib-home \
    ZLIB_DOWNLOAD_DIR=/data/downloads \
    ZLIB_BIN=/usr/local/bin/zlib

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/index.js"]
