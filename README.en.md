# BookNest

[简体中文](README.md) · [Design System](DESIGN.md) · [Architecture](docs/architecture.md) · [Docker Guide](docs/docker.md) · [Changelog](CHANGELOG.md)

A self-hosted personal e-book search, download, and library management web service built on top of [`heartleo/zlib`](https://github.com/heartleo/zlib).  
BookNest keeps the upstream binary unmodified behind an isolated MCP + CLI hybrid adapter layer, providing an editorial WebUI and single-container Docker deployment for personal use.

---

## Features (v0.1.0)

- **Discover & Search**: Search by title, author, or ISBN with format, language, publication year, exact match, and sort filters; browse recommended, popular, and saved shelves in **Shelf Grid** or **Compact List** mode.
- **Book Details & Cover Proxy**: Fetch full bibliographic details (ISBN-10/13, edition, pages, subjects, synopsis) via MCP `get_book`; proxy and cache covers without distorting aspect ratios, falling back cleanly to typographic covers when unavailable.
- **Downloads & Local Library**: Manage download queues with real-time SSE progress, cancellation, retries, and configurable duplicate-file handling (`rename`, `skip`, `overwrite`), keeping local tasks/files cleanly separated from upstream Z-Library history.
- **Account & Settings**: Authenticate via Netscape `cookies.txt` import (recommended) or email/password, detect session expiry, view daily quota, configure `ZLIB_PROXY`, and probe reachable mirrors via `zlib doctor --json`.
- **Bilingual & Themes**: Full Simplified Chinese (default) and English UI, plus Light and Dark themes.
- **Private Access Control**: Built-in single-user password gate (`scrypt` + HttpOnly HMAC session cookie), bound to `127.0.0.1` by default.

---

## Quick Start (Docker Compose)

```bash
# 1. Copy example configuration
cp .env.example .env

# 2. Build and start (listens on http://127.0.0.1:3000 by default)
docker compose up -d --build

# 3. Check container health
docker compose ps
```

Open `http://127.0.0.1:3000`, set your BookNest access password, and connect your Z-Library session in **Settings**.  
For Linux home-server production deployment, backup, and rollback instructions, see [docs/docker.md](docs/docker.md).

---

## Stack & Upstream Baseline

- **Backend**: Node.js 24 + TypeScript + Fastify + SQLite (`node:sqlite`)
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Radix UI
- **Upstream Dependency**: [`heartleo/zlib`](https://github.com/heartleo/zlib) `v0.0.16` (MIT License, pinned in [zlib-version.json](zlib-version.json))
