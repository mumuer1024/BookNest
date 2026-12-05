# Contributing to BookNest

Thank you for your interest in BookNest! This is a personal, community-friendly open-source project maintained on a best-effort basis without fixed SLAs.

## Development Setup

1. **Prerequisites**: Node.js 24+, TypeScript, and (for contract tests) the pinned `zlib` binary matching `zlib-version.json`.
2. **Frontend (`web/`)**:
   ```bash
   cd web
   npm ci
   npm run build
   ```
3. **Backend (`server/`)**:
   ```bash
   cd server
   npm ci
   npm run build
   npm test
   ```

## Guidelines

- Keep changes focused and minimal; follow the existing visual system in [DESIGN.md](DESIGN.md) and architecture boundaries in [docs/architecture.md](docs/architecture.md).
- Do not fork or embed modified `heartleo/zlib` source code; upstream integration stays isolated in `server/src/zlib/`.
- Never include real accounts, cookies, tokens, personal server names, or local machine paths in commits, tests, or screenshots.
- Pull requests from external forks run `ci.yml` with read-only permissions and have no access to release credentials.
