# BookNest

[English](README.en.md) · [设计规范](DESIGN.md) · [技术架构](docs/architecture.md) · [容器部署指南](docs/docker.md) · [安全策略](SECURITY.md) · [更新日志](CHANGELOG.md)

BookNest 是一款轻量、自托管、具有现代 Web UI 的私人电子书检索与下载管理工具，基于开源项目 [`heartleo/zlib`](https://github.com/heartleo/zlib) 提供的能力构建。

> **独立定位与合规声明**  
> - BookNest 为独立第三方开源工具，**并非 Z-Library 官方客户端**。  
> - 本项目仅用于个人学习、研究与管理您**有权获取和下载**的电子书资源。使用者应自觉遵守所在地区法律法规及相关服务条款，切勿用于公共下载服务、商业运营或任何规避访问限制的行为。

---

## 界面预览

![BookNest Discover](docs/images/discover.png)

![BookNest Downloads](docs/images/downloads.png)

---

## 核心功能（v0.1.0）

- **图书检索与浏览**：按书名、作者、ISBN 检索，支持格式（EPUB / PDF / MOBI / AZW3）、语言、出版年份、精确匹配与排序筛选；提供个性推荐、热门图书、收藏夹及「书架网格 / 紧凑列表」双视图模式。
- **书籍详情与封面代理**：通过 MCP `get_book` 获取 ISBN、版次、页数、分类与完整简介；封面图片经后端代理缓存并保持原始比例，缺失或加载失败时自动回退至排版式缺省封面。
- **下载中心与本地书库**：支持并发队列、SSE 实时进度、取消与重试、同名文件策略（自动重命名 / 跳过 / 覆盖），并将应用下载任务、本地已下载文件与上游账户历史清晰分离。
- **账户与网络设置**：支持 Netscape `cookies.txt` 导入（推荐）与邮箱密码登录、会话失效检测、每日配额展示、`ZLIB_PROXY` 代理配置及 `zlib doctor` 镜像可达性检测。
- **双语与主题**：默认简体中文，支持一键切换英文；支持日间与夜间主题。
- **私人访问保护**：内置单用户访问密码（`scrypt` 哈希 + HttpOnly HMAC 会话 Cookie），默认仅绑定 `127.0.0.1`。

---

## Docker Compose 快速部署（无需克隆源码）

以下方式适用于任意支持 Docker Compose 的 `linux/amd64` 主机（公开 GHCR 镜像**无需 GitHub 账户或 PAT** 即可直接拉取）：

### 1. 准备编排文件与目录
```bash
mkdir -p booknest && cd booknest
curl -fsSLO https://raw.githubusercontent.com/mumuer1024/BookNest/main/compose.prod.yaml
curl -fsSL https://raw.githubusercontent.com/mumuer1024/BookNest/main/.env.example -o .env

# 容器内以非 root 用户（UID/GID 1001）运行
mkdir -p ./data/{app,zlib-home/.config/zlib,downloads/.staging,cache/covers}
chown -R 1001:1001 ./data
```

### 2. 配置目录与网络参数（`.env`）
```dotenv
GHCR_OWNER=mumuer1024
BOOKNEST_VERSION=0.1.0
BOOKNEST_BIND_HOST=127.0.0.1   # 局域网/私有网络访问可改为 0.0.0.0 或内网 IP
BOOKNEST_PORT=3000
BOOKNEST_DATA_DIR=./data       # 应用数据库、上游会话与封面缓存
BOOKNEST_DOWNLOADS_DIR=./data/downloads  # 可独立指向已有书库或 NAS 目录
BOOKNEST_PASSWORD=             # 留空则通过首次打开网页向导设置
ZLIB_PROXY=                    # 可选，例如 http://127.0.0.1:7890
```

### 3. 启动服务
```bash
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d
docker compose -f compose.prod.yaml ps
```

---

## 首次使用与网络配置

1. **设置访问密码**：在浏览器打开 `http://127.0.0.1:3000`（或您配置的局域网地址），设置 BookNest 私人访问密码。
2. **网络与代理（如需）**：进入 **设置**，如需代理可在 `ZLIB_PROXY` 填写 `http://...` 或 `socks5://...` 后保存（Windows Docker Desktop 访问宿主机代理请使用 `http://host.docker.internal:<端口>`），然后点击 **检测可用镜像** 验证可达性。
3. **连接上游账户**：点击 **更新会话 / 导入 Cookie**，推荐使用浏览器导出的 Netscape 格式 `cookies.txt` 导入（也可使用邮箱与密码登录）。

---

## 版本升级与回滚

- **升级**：修改 `.env` 中的 `BOOKNEST_VERSION` 为目标稳定版本号，然后执行：
  ```bash
  docker compose -f compose.prod.yaml pull
  docker compose -f compose.prod.yaml up -d
  ```
- **回滚**：将 `BOOKNEST_VERSION` 改回上一稳定标签并重新执行 `docker compose -f compose.prod.yaml up -d` 即可，持久化目录中的数据会完整保留。

更多部署、反向代理 HTTPS 与可选备份说明，请参阅 [docs/docker.md](docs/docker.md)。

---

## 当前功能限制（v0.1.0）

- 暂不内置在线电子书阅读器。
- 仅支持单用户私人访问控制，不提供多用户权限系统。
- 「我的收藏」当前维护应用内收藏状态，不同步写入 Z-Library 远端收藏夹。
- 正式预构建镜像当前提供并验证了 `linux/amd64` 平台。

---

## 许可证与致谢

- BookNest 采用 [MIT License](LICENSE) 开源。
- 核心底层能力由 [`heartleo/zlib`](https://github.com/heartleo/zlib)（MIT License）提供；完整第三方版权声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
