# Contributing to BookNest

BookNest is a personal self-hosted ebook tool. Keep a change focused on one problem, and describe the user-visible behavior it changes. For UI work, see [the design system](DESIGN.md).

## Work locally

Use Node.js 24. To use the live upstream adapter outside Docker, put the binary pinned in [zlib-version.json](zlib-version.json) at `.tools/zlib` or `.tools/zlib.exe`, or set `ZLIB_BIN` to its path. Use the upstream release checksums to verify the binary.

In one terminal, from the repository root:

```sh
cd server
npm ci
npm run dev
```

In another terminal, also from the repository root:

```sh
cd web
npm ci
npm run dev
```

Open <http://127.0.0.1:5173>. Vite forwards API requests to the server on port 3000. The server uses the repository's `data/` directory by default. Set `BOOKNEST_DATA_DIR` to a disposable directory if you already use the default location for personal data.

## Check a change

Run `npm run build` in both `web/` and `server/`, and run `npm test` in `server/`. With the pinned binary present, the server tests check the CLI and MCP contract. Set `BOOKNEST_REQUIRE_ZLIB=1` to make a missing binary a test failure. The [architecture overview](docs/architecture.md) describes the main boundaries.

Use sample data for issues, tests, and screenshots. Keep accounts, cookies, tokens, private addresses, and personal file paths out of reports and commits. Submit vulnerabilities through the private process in [SECURITY.md](SECURITY.md).

## CI and releases

- [CI](.github/workflows/ci.yml) builds the frontend and backend, checks the pinned upstream binary contract, and builds the container.
- [Upstream release check](.github/workflows/upstream-zlib-check.yml) can open a dependency update pull request after checks pass. The change still needs review and merge.
- [Container release workflow](.github/workflows/release-ghcr.yml) publishes the Linux x86-64 image on a version tag. The standalone Compose and environment files are GitHub Release assets. Check them against the intended image tag when preparing a release.
