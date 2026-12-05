# BookNest

[English](README.en.md) · [设计规范](DESIGN.md) · [技术架构](docs/architecture.md) · [容器部署指南](docs/docker.md) · [更新日志](CHANGELOG.md)

基于开源项目 [`heartleo/zlib`](https://github.com/heartleo/zlib) 构建的私人电子书搜索、下载与管理服务。  
BookNest 采用「上游零侵入 + MCP/CLI 混合适配层」架构，提供独立 WebUI 与 Docker 容器化部署方案，仅面向个人使用及有权获取的电子书资源。

---

## 核心功能（v0.1.0）

- **图书发现与搜索**：支持书名、作者、ISBN 检索，按格式（EPUB / PDF / MOBI / AZW3）、语言、出版年份、精确匹配与排序筛选，支持个性推荐、热门图书、收藏夹及「书架网格 / 紧凑列表」双浏览模式。
- **书籍详情与封面代理**：通过 MCP `get_book` 获取 ISBN、版次、页数、分类与完整简介；封面图片经后端代理缓存并保持原始比例，缺失或加载失败时自动回退至排版式缺省封面。
- **下载中心与本地书库**：支持并发队列、SSE 实时进度、取消与重试、同名文件策略（自动重命名 / 跳过 / 覆盖），并将「应用下载任务」「本地已下载文件」与「上游账户历史」清晰分离。
- **账户与系统设置**：支持 Cookie 导入（推荐）与账号密码认证、会话过期检测与重认证提醒、每日配额展示、`ZLIB_PROXY` 代理配置及 `zlib doctor --json` 可用镜像检测。
- **双语与主题**：默认简体中文，支持一键切换英文；支持日间 / 夜间主题。
- **私人访问保护**：内置单用户访问密码（`scrypt` 哈希 + HttpOnly HMAC 会话 Cookie），默认绑定回环地址不暴露公网。

---

## 快速启动（Docker Compose）

```bash
# 1. 复制环境变量模板
cp .env.example .env

# 2. 构建并启动（默认监听 http://127.0.0.1:3000）
docker compose up -d --build

# 3. 查看运行状态
docker compose ps
```

首次访问 `http://127.0.0.1:3000` 后，按页面引导设置 BookNest 访问密码，并在 **设置** 中导入 Z-Library 会话 Cookie 或登录账户即可开始使用。

生产环境（Debian / Linux 家庭服务器）部署、备份与升级说明请参阅 [docs/docker.md](docs/docker.md)。

---

## 技术栈与上游基线

- **后端**：Node.js 24 + TypeScript + Fastify + SQLite（`node:sqlite`）
- **前端**：React 19 + TypeScript + Vite + Tailwind CSS v4 + Radix UI
- **上游依赖**：[`heartleo/zlib`](https://github.com/heartleo/zlib) `v0.0.16`（MIT License，静态二进制集中锁定于 [zlib-version.json](zlib-version.json)）
