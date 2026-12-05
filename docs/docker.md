# BookNest 容器部署、备份与运维指南

## 1. 本地开发 / 验收启动（`compose.yaml`）

```bash
cp .env.example .env
docker compose up -d --build
docker compose ps
```

默认访问地址：`http://127.0.0.1:3000`。  
若在 Windows Docker Desktop 中通过宿主机代理访问上游，可在 `.env` 或设置页将 `ZLIB_PROXY` 设为 `http://host.docker.internal:<代理端口>`。

---

## 2. Linux 家庭服务器生产部署（Debian 13 / `compose.prod.yaml`）

`compose.prod.yaml` 不依赖任何 Windows、WSL 或 Docker Desktop 特有配置，适用于 Kotya 等 Debian 13 家庭服务器：

### 2.1 准备目录与权限
容器内以非 root 用户 `booknest`（`UID=1001, GID=1001`）运行，宿主机持久化目录需提前授权：

```bash
mkdir -p /srv/booknest/data/{app,zlib-home/.config/zlib,downloads/.staging,cache/covers}
chown -R 1001:1001 /srv/booknest/data
```

### 2.2 配置环境变量（`.env`）与私有镜像拉取
```dotenv
GHCR_OWNER=<your-github-owner>
BOOKNEST_VERSION=v0.1.0
# 仅监听内网/私有网络 IP，或保持 127.0.0.1 配合反向代理（Caddy / Nginx）使用
BOOKNEST_BIND_HOST=0.0.0.0
BOOKNEST_PORT=3000
BOOKNEST_DATA_DIR=/srv/booknest/data
BOOKNEST_PASSWORD=请设置强访问密码
ZLIB_PROXY=
```

`v0.1.0` 正式支持并已验证 `linux/amd64` 平台。若 GHCR 仓库为私有，部署主机需先使用具备 `read:packages` 权限的 PAT 登录：
```bash
echo "<YOUR_GHCR_PAT>" | docker login ghcr.io -u <your-github-user> --password-stdin
```

### 2.3 启动与状态检查
```bash
docker compose -f compose.prod.yaml up -d
docker compose -f compose.prod.yaml ps
curl -fsS http://127.0.0.1:3000/api/health
```

> **安全建议**：若需在家庭局域网之外通过私有网络（如 Tailscale / WireGuard）或反代访问，请前置 HTTPS/TLS 反向代理，避免明文 HTTP 传输密码与会话 Cookie。

---

## 3. 数据持久化与备份恢复

### 持久化目录结构
- `data/app/booknest.db`：SQLite 数据库（下载任务、本地文件索引、BookNest 访问密码哈希、应用设置）
- `data/zlib-home/.config/zlib/`：上游 `zlib` 会话（`session.json`）、`.env`、`config.json`
- `data/downloads/`：已下载电子书文件
- `data/cache/covers/`：封面图片缓存（可随时重建）

### 备份步骤
```bash
# 建议先短暂停止容器以确保 SQLite WAL 落盘一致
docker compose -f compose.prod.yaml stop
tar -czf booknest-backup-$(date +%F).tar.gz -C /srv/booknest/data app zlib-home downloads
docker compose -f compose.prod.yaml start
```

### 恢复步骤
```bash
docker compose -f compose.prod.yaml stop
tar -xzf booknest-backup-YYYY-MM-DD.tar.gz -C /srv/booknest/data
chown -R 1001:1001 /srv/booknest/data
docker compose -f compose.prod.yaml start
```

---

## 4. 版本升级与回滚

上游 `zlib` 版本集中声明于仓库根目录 [zlib-version.json](../zlib-version.json)（当前锁定 `0.0.16`）。

- **升级**：修改 `.env` 中的 `BOOKNEST_VERSION`（如 `v0.1.1`），执行：
  ```bash
  docker compose -f compose.prod.yaml pull
  docker compose -f compose.prod.yaml up -d
  ```
- **回滚**：将 `BOOKNEST_VERSION` 切回上一已验证标签并重新执行 `docker compose -f compose.prod.yaml up -d`。`/data` 卷中的会话与电子书文件保持兼容保留，生产实例不会自动升级。
