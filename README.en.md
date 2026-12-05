<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/booknest-wordmark-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/booknest-wordmark-light.svg">
  <img src="docs/images/booknest-wordmark-light.svg" width="220" height="56" alt="BookNest">
</picture></h1>

Find ebooks, inspect editions, and manage downloads from a browser. BookNest runs on your own machine and saves books to a folder you choose. It’s an independent, unofficial project that connects to Z-Library through `heartleo/zlib`.

[简体中文](README.md) · [Quick start](#quick-start) · [Releases](https://github.com/mumuer1024/BookNest/releases)

## In use

![The Discover page with search filters and a shelf of book covers](docs/images/discover-en.png)

*Discover in BookNest. The screenshots on this page use sample data.*

## Quick start

Use Docker Compose on a Linux x86-64 host (`linux/amd64`). The public image can be pulled anonymously. Download both files from the same [release](https://github.com/mumuer1024/BookNest/releases/tag/v0.1.0) into a new directory:

- [compose.prod.yaml](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/compose.prod.yaml)
- [default.env.example](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/default.env.example)

Run these commands in that directory:

```sh
cp default.env.example .env
mkdir -p data/downloads
sudo chown 1001:1001 data data/downloads
docker compose -f compose.prod.yaml up -d
```

Open <http://127.0.0.1:3000> on the Docker host. To use BookNest from another device at home, [bind it to your host’s LAN address](docs/docker.en.md#lan-access).

## First sign-in

1. Create a **BookNest access password** to unlock your private instance.
2. In **Settings**, connect your **Z-Library account** by importing a Netscape-format `cookies.txt` session or signing in with your email and password.
3. If the host needs a proxy to reach Z-Library, set it in **Settings** and run the connection check. See the [deployment guide](docs/docker.en.md#upstream-connection).

## Find books and manage downloads

- **Discover.** Search by title, author, or ISBN. Filter by format, language, and year, or browse recommendations, popular books, and upstream favorites. Switch between a shelf and a compact list.
- **Inspect.** Open the details panel for the description, edition, and identifiers when the upstream record supplies them.
- **Download.** Follow the queue, cancel active jobs, and retry failed ones. The Downloads page has separate tabs for jobs, files saved by BookNest, and upstream account history.

<details>
<summary>Book details and Downloads</summary>

![A book’s detail panel with its cover, metadata, and description](docs/images/book-detail-en.png)

![The Downloads page with tabs for jobs, saved files, and upstream history](docs/images/downloads-en.png)

</details>

## Configuration and fit

Set `BOOKNEST_DOWNLOADS_DIR` in `.env` to store new downloads in a separate folder or a mounted NAS share. The local-files tab uses BookNest’s own index. Files already in the folder do not appear automatically.

BookNest is designed for one user on a trusted private network. The interface is available in English and Simplified Chinese, with light and dark themes. Open downloaded files in your preferred reading app.

## Documentation

- [Deploy and maintain BookNest](docs/docker.en.md) · [中文部署指南](docs/docker.md)
- [Architecture (Chinese)](docs/architecture.md) · [Interface design](DESIGN.md)
- [Contributing](CONTRIBUTING.md) · [Report a security issue](SECURITY.md) · [Changelog](CHANGELOG.md)

## License and credits

BookNest uses the [MIT License](LICENSE). The container ships the unmodified [heartleo/zlib](https://github.com/heartleo/zlib) binary. See the [third-party notices](THIRD_PARTY_NOTICES.md) for attribution. Use BookNest with ebooks you’re authorized to access and download.
