# BookNest 容器部署与运维指南

## 1. 无需克隆源码的生产部署（`compose.prod.yaml`）

适用于 Linux 家庭服务器（如 Debian 13）或任意支持 Docker Compose 的 `linux/amd64` 主机：

### 1.1 下载编排文件并准备目录
```bash
mkdir -p booknest && cd booknest
# 下载 compose.prod.yaml 与 .env.example
curl -fsSLO https://raw.githubusercontent.com/mumuer1024/BookNest/main/compose.prod.yaml
curl -fsSL https://raw.githubusercontent.com/mumuer1024/BookNest/main/.env.example -o .env
```

容器内以非 root 用户 `booknest`（`UID=1001, GID=1001`）运行，请确保宿主机挂载目录具备相应读写权限：
```bash
mkdir -p ./data/{app,zlib-home/.config/zlib,downloads/.staging,cache/covers}
chown -R 1001:1001 ./data
```

### 1.2 配置 `.env`
```dotenv
GHCR_OWNER=mumuer1024
BOOKNEST_VERSION=0.1.0
BOOKNEST_BIND_HOST=127.0.0.1
BOOKNEST_PORT=3000
BOOKNEST_DATA_DIR=./data
BOOKNEST_DOWNLOADS_DIR=./data/downloads
BOOKNEST_PASSWORD=
ZLIB_PROXY=
```

- **局域网 / 私有网络访问**：将 `BOOKNEST_BIND_HOST` 设为 `0.0.0.0` 或指定内网 IP；若在公网或不可信网络下通过域名访问，请前置 HTTPS/TLS 反向代理（如 Caddy / Nginx）。
- **独立书库目录**：可将 `BOOKNEST_DOWNLOADS_DIR` 指向已有 NAS 或书库目录（确保 `UID/GID 1001` 可写）。

### 1.3 拉取镜像并启动
公开 GHCR 镜像**无需登录 GitHub 账户或配置 PAT** 即可直接拉取：
```bash
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d
docker compose -f compose.prod.yaml ps
curl -fsS http://127.0.0.1:3000/api/health
```

*(若您部署的是私有 Fork 镜像，需先执行 `echo "<PAT>" | docker login ghcr.io -u <user> --password-stdin`。)*

---

## 2. 本地从源码构建运行（`compose.yaml`）

```bash
cp .env.example .env
docker compose up -d --build
```

若在 Windows Docker Desktop 中通过宿主机代理访问上游，可在 `.env` 或设置页将 `ZLIB_PROXY` 设为 `http://host.docker.internal:<代理端口>`。

---

## 3. 版本升级与回滚

- **升级**：修改 `.env` 中的 `BOOKNEST_VERSION` 为目标稳定版本号，执行：
  ```bash
  docker compose -f compose.prod.yaml pull
  docker compose -f compose.prod.yaml up -d
  ```
- **回滚**：将 `BOOKNEST_VERSION` 改回上一已验证版本标签并重新执行 `docker compose -f compose.prod.yaml up -d`。持久化目录中的会话、数据库与电子书文件保持兼容保留。

---

## 4. 数据备份与恢复（可选维护）

- `data/app/booknest.db`：SQLite 数据库（下载任务、本地文件索引、访问密码哈希、应用设置）
- `data/zlib-home/.config/zlib/`：上游 `zlib` 会话（`session.json`）、`.env`、`config.json`
- `BOOKNEST_DOWNLOADS_DIR`：已下载电子书文件

```bash
# 备份（建议短暂停止容器以确保 SQLite WAL 一致性）
docker compose -f compose.prod.yaml stop
tar -czf booknest-backup-$(date +%F).tar.gz -C ./data app zlib-home downloads
docker compose -f compose.prod.yaml start

# 恢复
docker compose -f compose.prod.yaml stop
tar -xzf booknest-backup-YYYY-MM-DD.tar.gz -C ./data
chown -R 1001:1001 ./data
docker compose -f compose.prod.yaml start
```
