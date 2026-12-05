# 部署与维护

BookNest 面向可信家庭网络上的个人使用。准备 Docker Compose 和 Linux x86-64 主机（`linux/amd64`）。公开镜像可以匿名拉取。

## 安装

从 [BookNest v0.1.0](https://github.com/mumuer1024/BookNest/releases/tag/v0.1.0) 的附件下载 [compose.prod.yaml](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/compose.prod.yaml) 和 [default.env.example](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/default.env.example)，放在同一个新目录。附件配套使用，默认镜像为 `ghcr.io/mumuer1024/booknest:0.1.0`。Git 标签里的源码快照和 `main` 分支里的文件各有自己的用途，独立部署以发行附件为准。

在该目录运行：

```sh
cp default.env.example .env
mkdir -p data/downloads
sudo chown 1001:1001 data data/downloads
docker compose -f compose.prod.yaml up -d
```

这组命令使用默认路径。容器以 UID/GID `1001:1001` 运行。使用自定义目录时，先创建对应目录，并确保容器用户有实际读写权限。

## 首次使用

在 Docker 主机上打开 <http://127.0.0.1:3000>，设置 BookNest 访问密码。也可以在启动前通过 `BOOKNEST_PASSWORD` 初始化新实例，已有密码保存在应用数据库中。

进入**设置**连接 Z-Library 账户。可以导入 Netscape 格式的 `cookies.txt` 会话，也可以使用邮箱和密码登录。会话失效时，在这里重新连接。请妥善保管 Cookie、应用数据和相关备份。

### 局域网访问

默认监听 `127.0.0.1`，只有 Docker 主机能直接访问。在可信家庭局域网使用时，将 `.env` 中的 `BOOKNEST_BIND_HOST` 改为**主机自己的局域网地址**，例如 `192.168.1.20`。运行 `docker compose -f compose.prod.yaml up -d` 后，从另一台设备打开 `http://192.168.1.20:3000`。如果修改了 `BOOKNEST_PORT`，访问地址也要使用新端口。

建议先在本机完成初始密码设置，再开放局域网访问。远程使用时可通过可信私有网络访问，需要 HTTPS 时可在前面部署终止 TLS 的反向代理。

### 上游连接

如果 BookNest 无法连接上游，先在**设置**中检测可用镜像。需要代理时，填入容器能访问的 HTTP 或 SOCKS5 代理地址并保存，也可以通过部署用的 `.env` 设置 `ZLIB_PROXY`。通过 Compose 修改环境变量后重新运行 `up -d`。

容器内的 `127.0.0.1` 指向容器本身。使用宿主机代理时，请选容器可达的地址，并确认代理监听在相应接口。Docker Desktop 上可使用 `host.docker.internal`。Linux 上请根据本机网络配置选择容器可达地址，发行附件没有预设这个主机名的映射。

## 数据与下载目录

| 宿主机设置 | 容器路径 | 内容 |
| --- | --- | --- |
| `BOOKNEST_DATA_DIR`，默认 `./data` | `/data` | `app/` 内有应用数据库，`zlib-home/` 保存上游会话与配置，`cache/` 保存封面缓存。 |
| `BOOKNEST_DOWNLOADS_DIR`，默认 `./data/downloads` | `/data/downloads` | 已下载书籍和下载过程中的 `.staging/`。 |

要将书籍存入独立磁盘或已经挂载的 NAS 目录，在 `.env` 中设置 `BOOKNEST_DOWNLOADS_DIR`，例如 `/mnt/library/booknest`，确保 UID/GID `1001:1001` 可写，再运行 `up -d`。如同时更改应用目录和下载目录，请分别设置两项。切换路径时，应用会使用你挂载的目录，已有书籍需要自行迁移。

「本地文件」来自应用数据库里的下载索引，已有文件或从外部复制到该目录的书籍不会自动列入。迁移已有 BookNest 下载时，请保留应用数据库及文件的相对位置。更改挂载目录前请先停止应用。

## 更新与回滚

查看目标版本的发行说明。确认目标镜像标签后修改 `.env` 中的 `BOOKNEST_VERSION`，再运行：

```sh
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d
```

回滚时可把镜像标签改回已验证的旧版本，并使用与该版本兼容的部署文件和持久化数据。保留挂载目录意味着文件会继续存在，旧版本能否读取这些数据取决于版本兼容性。需要还原数据时，使用与目标版本匹配的备份。

### 可选备份

在需要迁移或希望保留更新前的还原点时，可以先用 `docker compose -f compose.prod.yaml stop` 停止应用，再复制应用数据目录。停止服务后复制整个目录可同时保留 SQLite 相关文件。若下载目录单独挂载，且也希望备份书籍，请复制那个实际目录。封面缓存可省略。备份完成后用 `docker compose -f compose.prod.yaml start` 恢复运行。

恢复时先停服务，将备份放入相应挂载路径并确认容器用户可读写，再用对应版本启动。应用数据包含会话与配置，备份应按私人数据保管。

## 常见问题

- **容器反复退出。** 用 `docker compose -f compose.prod.yaml logs --tail=80 booknest` 查看启动错误。优先核对两个目录的权限、镜像平台和宿主机端口。
- **本机正常，其他设备打不开。** 检查 `BOOKNEST_BIND_HOST`、端口和主机防火墙。可在 Docker 主机上请求 `/api/health` 检查应用是否运行，该端点只反映应用进程的健康状态。
- **能进入 BookNest，但无法找书或下载。** 检查上游账户会话、镜像可达性和代理。界面显示配额时，以账户实际可用额度为准。
