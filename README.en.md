# BookNest

[简体中文](README.md) · [Design System](DESIGN.md) · [Architecture](docs/architecture.md) · [Docker Guide](docs/docker.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

BookNest is a lightweight, self-hosted e-book search and download management web service powered by [`heartleo/zlib`](https://github.com/heartleo/zlib).

> **Independent Project & Compliance Notice**  
> - BookNest is an independent open-source project and is **not an official Z-Library client**.  
> - It is intended solely for personal, lawful use with e-book resources you are authorized to access and download. Users must comply with applicable laws and terms of service.

---

## Screenshots

![BookNest Discover](docs/images/discover.png)

![BookNest Downloads](docs/images/downloads.png)

---

## Features (v0.1.0)

- **Discover & Search**: Search by title, author, or ISBN with format (EPUB / PDF / MOBI / AZW3), language, publication year, exact match, and sort filters; switch between **Shelf Grid** and **Compact List** views.
- **Book Details & Cover Proxy**: Fetch full bibliographic details (ISBN-10/13, edition, pages, subjects, synopsis) via MCP `get_book`; proxy and cache covers while preserving original aspect ratios, with clean typographic fallbacks.
- **Downloads & Local Library**: Concurrent queue with real-time SSE progress, cancellation, retries, and duplicate-file handling (`rename`, `skip`, `overwrite`), keeping local tasks and files separate from upstream account history.
- **Account & Network Settings**: Netscape `cookies.txt` import (recommended) or email/password login, session expiry detection, daily quota display, `ZLIB_PROXY` configuration, and `zlib doctor` mirror checks.
- **Bilingual & Themes**: Simplified Chinese and English UI, plus Light and Dark themes.
- **Private Access Gate**: Built-in single-user password authentication (`scrypt` + HttpOnly HMAC cookie), bound to `127.0.0.1` by default.

---

## Quick Start with Docker Compose (No Source Clone Required)

For `linux/amd64` hosts (public GHCR images can be pulled **without a GitHub account or PAT**):

### 1. Download Compose Files & Prepare Directories
```bash
mkdir -p booknest && cd booknest
curl -fsSLO https://raw.githubusercontent.com/mumuer1024/BookNest/main/compose.prod.yaml
curl -fsSL https://raw.githubusercontent.com/mumuer1024/BookNest/main/.env.example -o .env

# Container runs as non-root UID/GID 1001
mkdir -p ./data/{app,zlib-home/.config/zlib,downloads/.staging,cache/covers}
chown -R 1001:1001 ./data
```

### 2. Configure `.env`
```dotenv
GHCR_OWNER=mumuer1024
BOOKNEST_VERSION=0.1.0
BOOKNEST_BIND_HOST=127.0.0.1   # Set to 0.0.0.0 or a LAN IP for private network access
BOOKNEST_PORT=3000
BOOKNEST_DATA_DIR=./data       # App DB, upstream session, and cover cache
BOOKNEST_DOWNLOADS_DIR=./data/downloads  # Independent e-book downloads directory
BOOKNEST_PASSWORD=             # Leave blank to set via initial WebUI setup
ZLIB_PROXY=                    # Optional proxy URL, e.g. http://127.0.0.1:7890
```

### 3. Start the Service
```bash
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d
docker compose -f compose.prod.yaml ps
```

---

## First-Time Setup & Proxy Configuration

1. Open `http://127.0.0.1:3000` (or your configured LAN address) and create your private BookNest access password.
2. In **Settings**, configure `ZLIB_PROXY` if your network requires a proxy (use `http://host.docker.internal:<port>` when reaching a host proxy from Windows Docker Desktop), then click **Run doctor check**.
3. Click **Update session / import cookies** and import a Netscape `cookies.txt` export (recommended) or sign in with your account credentials.

---

## Upgrading & Rolling Back

- **Upgrade**: Update `BOOKNEST_VERSION` in `.env` to a newer stable tag, then run:
  ```bash
  docker compose -f compose.prod.yaml pull
  docker compose -f compose.prod.yaml up -d
  ```
- **Rollback**: Set `BOOKNEST_VERSION` back to the previous verified tag and run `docker compose -f compose.prod.yaml up -d`. Persistent data in `./data` remains intact.

See [docs/docker.md](docs/docker.md) for reverse-proxy HTTPS guidance and optional backup/restore commands.

---

## Current Limitations (v0.1.0)

- No built-in online e-book reader.
- Single-user private access gate only (no multi-user RBAC).
- Local "Saved" bookmarks are managed within BookNest and do not sync back to remote Z-Library favorites.
- Official prebuilt GHCR images currently target `linux/amd64`.

---

## License & Acknowledgments

- BookNest is released under the [MIT License](LICENSE).
- Powered by [`heartleo/zlib`](https://github.com/heartleo/zlib) (MIT License). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for upstream copyright notices.
