# Changelog

All notable changes to BookNest are documented in this file.

## [0.1.0] - 2026-12-05

### Added
- **Architecture & Upstream Adapter**: Isolated `ZlibAdapter` integrating `heartleo/zlib` `v0.0.16` via stdio MCP (`get_book`, `download_book`, `get_profile`, `get_download_history`, `delete_download_history`) and CLI `--json` (`search`, `recommended`, `most-popular`, `favorites`, `doctor`, `login`, `logout`, `version`).
- **Backend Service**: Fastify API with `node:sqlite` persistence, `scrypt` + HMAC HttpOnly single-user authentication, SSRF-safe cover proxy & disk cache, per-task `.staging` download isolation, duplicate-file policies (`rename`, `skip`, `overwrite`), and SSE real-time progress events.
- **WebUI ("Archival Folio")**: Bilingual (`zh-CN` default / `en`) React + Tailwind CSS interface with Light/Dark themes, widescreen (`2560×1440`) to mobile (`390×844`) responsive layouts, Shelf Grid / Compact List view modes, query cache & scroll retention, and slide-over book detail drawer.
- **Containerization & Maintenance**: Multi-stage `Dockerfile` with SHA256-verified `zlib` binary, non-root `booknest` user (`uid=1001`), `tini` init, `/api/health` check, production `compose.prod.yaml`, and GitHub Actions CI / upstream release check / GHCR workflows.
