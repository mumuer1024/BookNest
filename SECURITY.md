# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in BookNest (such as authentication bypass, path traversal, SSRF, or credential exposure), please **do not** open a public issue.

Instead, report it privately via GitHub Security Advisories (**Security -> Advisories -> Report a vulnerability**).

## Scope & Operational Boundaries

- BookNest is designed for **personal, self-hosted use** on trusted local or private networks.
- Do **not** expose BookNest directly to the public internet without a TLS-terminating reverse proxy (e.g., Caddy or Nginx).
- Never commit `data/`, `.env`, `session.json`, `cookies.txt`, or `booknest.db` to version control.
- Upstream Z-Library authentication and network transport are delegated to [`heartleo/zlib`](https://github.com/heartleo/zlib). Vulnerabilities specific to `zlib` itself should be reported to the upstream project.
