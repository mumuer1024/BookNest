# BookNest 技术架构设计文档

> **版本**：v1.0（Phase 1 审阅定稿）  
> **上游基线**：[`heartleo/zlib`](https://github.com/heartleo/zlib) `v0.0.16`  
> **部署目标**：本地开发（Windows 11 + WSL2 + Docker Desktop）→ 生产部署（Kotya / Debian 13 + Docker Compose，需单独授权）

---

## 1. 系统定位与核心原则

BookNest 是面向个人使用的私人电子书搜索、下载与管理服务，提供独立 WebUI 与容器化生命周期管理。

1. **上游零侵入**：不 Fork 或修改 `heartleo/zlib` 源码，直接以官方静态二进制作为运行依赖。
2. **适配层隔离**：所有与 `zlib` 的交互统一收口至后端 `ZlibAdapter` 模块，前端与业务层不直接耦合上游命令参数或内部结构。
3. **版本独立管理**：锁定经过验证的 `zlib` Release 版本（`v0.0.16`）并校验 SHA256，支持独立升级与回滚。
4. **安全与私人边界**：默认不暴露公网；内置单用户访问认证；敏感凭据（密码、Cookie、代理凭据、签名下载链接）严禁进入仓库、日志或前端响应。

---

## 2. 技术栈选型

| 层级 | 选型 | 说明 |
| --- | --- | --- |
| **后端** | Node.js 22/24 LTS + TypeScript + Fastify | 与 `@modelcontextprotocol/sdk` 原生契合；擅长 SSE 实时推送与异步子进程管理；全栈统一 TS 类型与 Zod 校验 |
| **前端** | React + TypeScript + Vite + Tailwind CSS + shadcn/ui | 组件可访问性基础（shadcn/ui）与定制视觉系统分离；构建产物由 Fastify 统一静态托管 |
| **数据存储** | SQLite | 单文件持久化，零外部数据库运维成本，存储本地下载任务队列、已下载文件索引、应用设置与访问密码哈希 |
| **容器化** | 单容器多阶段构建（`node:22-bookworm-slim` + `tini` + 静态 `zlib`） | 适合家庭服务器轻量运维 |

---

## 3. 上游集成方案：MCP 为主 + CLI `--json` 补齐

基于对 `heartleo/zlib` 源码的核查：
- **`zlib mcp`（Stdio JSON-RPC）**：长驻进程共享连接池；唯一提供 `get_book`（ISBN、版次、页数、分类、完整简介）的接口；支持 `download_book` 实时 `notifications/progress` 进度与取消、`get_profile` 配额查询、`--allowed-dir` 目录沙箱。但 `mcpBook` 为节省 Token 刻意省略了 `cover` 字段，且无认证/配置/镜像管理。
- **`zlib <cmd> --json`（CLI 子进程）**：`search --json`、`favorites --json`、`recommended --json`、`most-popular --json` 完整返回 `cover` 字段；提供 `login`（密码或 `--cookies`）、`logout`、`doctor --json --proxy`、`mirrors`、`version`。无 `get_book` 命令。
- **`zlib opds`**：仅在 `main` 分支新增（`v0.0.16` 未包含），且缺少筛选参数、书籍详情、配额与落盘控制，不作为主接口。

因此采用 **MCP + CLI 混合适配层**：
- **MCP 长驻通道**：`get_book`、`download_book`、`get_profile`、`get_download_history`、`delete_download_history`、`check_domains`。
- **CLI `--json` 通道**：`search --json`、`favorites --json`、`recommended --json`、`most-popular --json`（获取含封面的列表）、`login`、`logout`、`doctor --json`、`mirrors`、`version`。

---

## 4. 混合适配层关键机制设计

### 4.1 MCP 与 CLI 的会话共享、更新感知与并发控制

1. **会话共享**：
   - 容器内统一设置 `HOME=/data/zlib-home`，MCP 与 CLI 子进程均从 `/data/zlib-home/.config/zlib/` 读写 `session.json` 与 `.env`。
2. **更新感知**：
   - `zlib mcp` 在每次工具调用时都会通过 `loadMCPClient` 重新读取 `session.json`。因此通过 CLI 完成 `zlib login` 或 `zlib logout` 后，长驻 MCP 进程的下一次请求会立即感知新会话，无需重启。
   - 若修改了 `.env` 中的 `ZLIB_PROXY` 或 `ZLIB_DOMAIN` 等影响传输层的配置，适配层会主动向 `zlib mcp` 发送优雅关闭信号并重建子进程，使新代理/域名配置生效。
3. **并发控制与状态机**：
   - **认证互斥锁（`AuthMutex`）**：`login` / `logout` 等写入 `session.json` 的操作在适配层内串行化，防止并发认证请求互相覆盖。
   - **下载并发队列**：适配层维护下载任务队列，默认限制并发 `download_book` 数为 `2`，避免触发上游限流或占满连接池。
   - **全局会话状态机**（`authenticated` / `session_expired` / `unauthenticated`）：任一 MCP 或 CLI 调用返回退出码 `3` 或会话失效错误时，状态机立即切换为 `session_expired`，暂停后续排队中的下载任务并在 UI 提示重新认证。

### 4.2 登录凭据传递方式与命令行参数暴露风险

通过核查 `internal/cli/login.go` 确认：上游 `zlib login` 仅支持 `--email`/`--password` 命令行参数或交互式 TUI 表单，**暂不支持通过环境变量或 stdin 管道直接传入密码**。

- **暴露风险**：使用 `--password` 参数会在子进程执行瞬间将密码暴露于 `/proc/<pid>/cmdline`。
- **缓解与分级策略**：
  1. **首选推荐 Cookie 导入**：WebUI 登录弹窗优先提供 **Netscape `cookies.txt` 导入**（`zlib login --cookies <temp_file> --domain <url>`）。临时文件写入受限私有目录（权限 `0600`），导入完成后立即 unlink 删除，全程不触碰账户密码，且可规避 EAPI 密码登录偶发的 `Authorization failed` 风控拦截。
  2. **密码登录隔离**：当用户选择账号密码登录时，后端强制使用 `execFile('zlib', [...])`（禁用 shell，杜绝命令注入与 shell 历史残留），仅在内存中单次传递参数；容器内以独立非 root 用户 `booknest` 运行，登录完成后立即释放内存引用，**严禁落盘、严禁写入日志、严禁回传前端**。

### 4.3 数据结构归一化、错误处理与兼容性测试策略

1. **数据结构归一化**：
   - 适配层对上暴露统一领域模型：`BookSummary`、`BookDetail`、`SearchPage`、`UserProfile`、`HistoryItem`、`DownloadTask`、`DomainCheck`。
   - 对上游字段做防御性归一化：校验 `id:hash` 复合格式；将上游 `year: "0"` 统一转为 `null`；缺失字段填充明确默认值；所有外部文本视为不可信纯文本，前端渲染时严格转义。
   - **封面代理与缓存**：后端 `/api/covers/:key` 代理获取并缓存封面至 `/data/cache/covers`，复刻上游 `cover.go` 的安全校验（仅 HTTPS、禁止私网/回环 IP、限制重定向与 2 MiB 大小），避免浏览器直连泄露客户端 IP 或防盗链失败。
2. **统一错误码映射与脱敏**：
   - 将 CLI 退出码（`3` 认证失效、`4` 网络/反爬保护、`2` 参数错误、`130` 取消）与 MCP 错误归类为标准业务错误码：`AUTH_REQUIRED`、`SESSION_EXPIRED`、`NETWORK_BLOCKED`、`QUOTA_EXHAUSTED`、`UPSTREAM_ERROR`。
   - 错误消息经统一脱敏器处理，仅保留 URL 的 `scheme://host`，屏蔽签名下载链接、Cookie 与代理凭据。
3. **兼容性测试策略**：
   - **适配层单元测试**：使用固定 Mock JSON/RPC 报文测试字段归一化、错误码映射、URL 脱敏与路径安全校验。
   - **上游二进制契约测试**：在 Docker 构建或 CI 阶段直接调用真实 `zlib` 二进制验证 `version` 匹配、`--help` 参数存在性、MCP `initialize` + `tools/list` 握手及工具 Schema 兼容性（无需外网）。
   - **真实环境冒烟验收**：在本地容器启动后使用真实测试账户验证端到端搜索、详情、下载与重启恢复。

---

## 5. 数据持久化与目录结构

容器统一挂载单一宿主机持久化根目录至 `/data`：

```text
/data
├── app/
│   └── booknest.db          # SQLite：下载任务、本地文件索引、BookNest 访问密码哈希、应用设置
├── zlib-home/               # 映射为容器 HOME，隔离并持久化上游配置
│   └── .config/zlib/
│       ├── session.json     # Z-Library 登录会话 Cookie 与域名
│       ├── .env             # ZLIB_DOMAIN, ZLIB_PROXY, ZLIB_DOWNLOAD_RETRIES 等
│       └── config.json      # 自定义镜像 user_mirrors 等
├── downloads/               # MCP --allowed-dir 沙箱根目录
│   ├── .staging/<taskId>/   # 单任务临时下载目录，避免同名覆盖
│   └── <最终电子书文件>      # 按用户策略（重命名/跳过/覆盖）原子移入
└── cache/
    └── covers/              # 封面图片本地缓存
```

---

## 6. 首版安全基线

- **BookNest 私人访问控制**：内置单用户访问密码（`scrypt` 哈希存储），HttpOnly + SameSite=Lax Cookie 会话（在 HTTPS / `X-Forwarded-Proto: https` 下自动启用 `Secure` 标记），登录接口内置单 IP 失败限流（60 秒内最多 5 次失败尝试）。
- **子进程与配置隔离**：`zlib` 子进程仅继承显式白名单环境变量（不继承 `BOOKNEST_PASSWORD`）；`.env` 写入强制校验白名单键名并拒绝换行与控制字符。
- **文件、符号链接与 SSRF 安全**：所有文件下载、获取与删除均经 `path.resolve` + `fs.realpathSync` 校验，阻断路径穿越与符号链接逃逸；封面代理采用 DNS 解析后 IP 校验（拦截私网/回环/CGNAT/IPv6 内网段）、禁用重定向并流式限制 2 MiB 上限。
- **网络暴露边界**：Compose 默认绑定 `127.0.0.1:3000:3000` 或受信任局域网接口，不默认暴露公网。

---

## 7. 镜像探测与前端查询缓存补充契约

- **镜像探测（`doctor --json`）**：上游 `zlib v0.0.16 doctor --json` 仅返回 `domain`、`status`（`healthy`）、`http_status` 与 `final_url`，不返回延迟字段。后端保留 `httpStatus` 与 `latencyMs: null`，前端明确区分「可用（延迟未提供）」、「有效延迟（ms）」、「超时」与「不可用」，严禁将缺失延迟误报为超时。
- **发现页状态保留与轻量缓存**：`DiscoverQueryState`（搜索词、筛选、排序、目录、页码、`scrollY`）提升至应用级状态，配合有界 LRU/TTL 查询缓存（上限 30 条、TTL 5 分钟）与并发去重。标签页切换命中缓存不发起上游请求；仅在手动刷新、Z-Library 会话更新或代理配置变更时使缓存失效。
