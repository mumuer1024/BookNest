# Deploy and maintain BookNest

BookNest runs on a trusted private network. The published image targets Linux x86-64 (`linux/amd64`) and can be pulled anonymously. You’ll need Docker Compose.

## Install

Download [compose.prod.yaml](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/compose.prod.yaml) and [default.env.example](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/default.env.example) from the same [v0.1.0 release](https://github.com/mumuer1024/BookNest/releases/tag/v0.1.0). Use those deployment assets as a pair. The Git tag is a source snapshot, and files on `main` may change independently. The assets default to `ghcr.io/mumuer1024/booknest:0.1.0`.

In a new directory containing the two files, run:

```sh
cp default.env.example .env
mkdir -p data/downloads
sudo chown 1001:1001 data data/downloads
docker compose -f compose.prod.yaml up -d
```

Open <http://127.0.0.1:3000> on the Docker host and create a private BookNest password. To initialize a fresh instance with a password, set `BOOKNEST_PASSWORD` before starting it. In **Settings**, connect your Z-Library account with a Netscape-format `cookies.txt` export or your email and password. Return to Settings if the upstream session expires.

## LAN access

The default bind address, `127.0.0.1`, allows access from the Docker host itself. After setting up the BookNest password, set `BOOKNEST_BIND_HOST` in `.env` to the host’s LAN address, such as `192.168.1.20`. Run `docker compose -f compose.prod.yaml up -d`, then open `http://192.168.1.20:3000` from another device on the trusted network. If you change `BOOKNEST_PORT`, use that port in the URL. For remote use, connect over a trusted private network. A TLS-terminating reverse proxy can provide HTTPS.

## Upstream connection

Use the connection check in **Settings** to see which mirrors the instance can reach. To use a proxy, save a reachable HTTP or SOCKS5 proxy address in Settings, or set `ZLIB_PROXY` in the deployment `.env` and rerun `up -d`. Inside the container, `127.0.0.1` is the container’s own loopback. To reach a proxy on the host, use an address the container can reach. On Docker Desktop that can be `host.docker.internal`.

## Data and downloads

- `BOOKNEST_DATA_DIR` defaults to `./data` and holds the database, upstream session and settings, and cover cache.
- `BOOKNEST_DOWNLOADS_DIR` defaults to `./data/downloads`. Set it to another host directory or a mounted NAS share to store books separately. Both host directories must be writable by UID/GID `1001:1001`.

BookNest’s local-file list comes from its download index. Existing files in a mounted directory are not scanned. If you relocate existing downloads, stop the service first and keep the database together with the files at their existing relative paths.

## Updates and optional backups

Read the target release notes, set `BOOKNEST_VERSION` to its image tag, and run:

```sh
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d
```

For a rollback, use a previous verified tag with compatible deployment files and data. Keep a matching backup if you need a recovery point before an upgrade.

To make a backup, stop the service with `docker compose -f compose.prod.yaml stop` and copy the app data directory. Copy the actual downloads directory too if it is mounted separately and you want to keep the books. The cover cache can be omitted. Start the service again with `docker compose -f compose.prod.yaml start`. To restore, stop the service, restore the backed-up directories to the matching mount paths, check permissions, and start the matching release. Treat backups as private because they can contain upstream sessions and settings.

## Troubleshooting

- **The container keeps restarting.** Run `docker compose -f compose.prod.yaml logs --tail=80 booknest`. Check mount permissions, image architecture, and whether the host port is already in use.
- **Another device cannot connect.** Check the bind address, host firewall, and port. The `/api/health` endpoint checks whether the app process is responding.
- **BookNest opens, but search or downloads fail.** Check your upstream session and mirror connectivity. If a quota is shown, it reflects the upstream account.

[中文部署指南](docker.md)
