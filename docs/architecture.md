# BookNest 架构

浏览器访问由 Fastify 托管的 React 界面。搜索、账户操作和下载都经过后端。Docker 发行版把界面、服务端和未经修改的上游 `zlib` 二进制装进同一个容器。

```mermaid
flowchart TD
    UI["浏览器界面"] -->|HTTP 请求| API["Fastify API"]
    API -->|下载与文件索引| DB["SQLite"]
    API -->|任务进度| UI
    API --> Adapter["ZlibAdapter"]
    Adapter -->|书籍详情、下载、账户历史| MCP["zlib MCP"]
    Adapter -->|检索、登录、网络检测| CLI["zlib CLI"]
    API -->|下载落盘| Files["下载目录"]
```

## 界面与 API

`web/` 使用 React、Vite、Tailwind CSS 和 Radix UI。发现页在浏览、详情和其他页面之间保留筛选及滚动状态，并缓存查询结果。下载页通过服务端事件接收任务及本地文件更新。设计规范见 [DESIGN.md](../DESIGN.md)。

`server/` 使用 Node.js 24、Fastify 和内置的 `node:sqlite`。服务器验证输入并为私人实例提供一套访问密码与会话。BookNest 会话独立于上游账户会话。部署与文件权限见[部署指南](docker.md)。

## 上游适配

`server/src/zlib/` 集中处理 [heartleo/zlib](https://github.com/heartleo/zlib) 的字段归一化、错误映射、会话和子进程。版本锁定在 [zlib-version.json](../zlib-version.json)，镜像构建时验证上游发行文件的 SHA‑256。

- 长驻 MCP 通道用于详情、资料、下载进度、账户配额和下载历史。
- CLI 用于搜索、推荐、热门、收藏、登录与登出，以及镜像可达性检测。
- 两个通道共用容器内的上游配置目录。适配层串行处理会话写入，并在更新传输配置后关闭 MCP 连接，后续请求会重新建立连接。
- 邮箱密码登录通过子进程参数传递。Cookie 导入使用临时文件。容器中仍须按凭据保管持久化的上游会话文件。

## 下载与存储

`DownloadManager` 管理下载任务、取消、重试和同名文件处理，最多同时执行两个任务。下载先写入每个任务的临时目录，随后移动到目标目录并记录索引。上游历史、应用任务和本地文件各有自己的数据来源。应用通过 SQLite 保存任务、本地文件索引和实例设置。

封面通过后端获取和缓存，界面保留原始比例并提供默认封面。数据目录映射、文件迁移与可选备份见[数据与下载目录](docker.md#数据与下载目录)。

## 开发与发行

[贡献指南](../CONTRIBUTING.md)记录本地开发、契约测试、上游版本检查和容器发布流程。安全问题请按[安全政策](../SECURITY.md)私下报告。
