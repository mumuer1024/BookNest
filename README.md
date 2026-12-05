<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/booknest-wordmark-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/booknest-wordmark-light.svg">
  <img src="docs/images/booknest-wordmark-light.svg" width="220" height="56" alt="BookNest">
</picture></h1>

BookNest 是一款自托管电子书工具。你可以在浏览器里查找书籍、查看详情、管理下载，并把文件保存到自己的目录。它是独立的非官方项目，通过 `heartleo/zlib` 连接 Z-Library。

[English](README.en.md) · [快速部署](#快速部署) · [发行版本](https://github.com/mumuer1024/BookNest/releases)

## 界面预览

![BookNest 发现页，上方是搜索和筛选，下方是书架网格](docs/images/discover.png)

*BookNest 发现页。本页截图均使用示例数据。*

## 快速部署

准备一台支持 Docker Compose 的 Linux x86-64 主机（`linux/amd64`）。公开镜像支持匿名拉取。从同一个[发行版本](https://github.com/mumuer1024/BookNest/releases/tag/v0.1.0)下载以下文件，放进一个新目录。

- [compose.prod.yaml](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/compose.prod.yaml)
- [default.env.example](https://github.com/mumuer1024/BookNest/releases/download/v0.1.0/default.env.example)

在该目录运行：

```sh
cp default.env.example .env
mkdir -p data/downloads
sudo chown 1001:1001 data data/downloads
docker compose -f compose.prod.yaml up -d
```

在 Docker 主机上打开 <http://127.0.0.1:3000>。如果想用家里的其他设备访问，请[绑定主机的局域网地址](docs/docker.md#局域网访问)。

## 首次使用

1. 创建 **BookNest 访问密码**，用它进入你的私人实例。
2. 在**设置**中连接 **Z-Library 账户**。可以导入 Netscape 格式的 `cookies.txt` 会话，也可以用邮箱和密码登录。
3. 如果主机需要通过代理连接 Z-Library，在**设置**中填写代理并检测可用镜像。详见[上游连接](docs/docker.md#上游连接)。

## 查找书籍与管理下载

- **发现。** 按书名、作者或 ISBN 搜索，再按格式、语言和出版年份筛选。也可以浏览个性推荐、热门图书和上游收藏，或在书架网格与紧凑列表之间切换。
- **查看详情。** 打开书籍侧栏查看简介、版次和书号，具体字段取决于上游记录。
- **管理下载。** 查看队列进度、取消进行中的任务，或重试失败的任务。下载页分别提供任务队列、BookNest 已保存文件和上游账户历史。

<details>
<summary>查看书籍详情与下载中心</summary>

![书籍详情侧栏，展示封面、书目信息和简介](docs/images/book-detail.png)

![下载与本地书库页面，包含任务队列、本地文件和上游历史](docs/images/downloads.png)

</details>

## 常用配置

在 `.env` 中用 `BOOKNEST_DOWNLOADS_DIR` 指定独立的下载目录，也可以指向已经挂载的 NAS 共享目录。「本地文件」显示 BookNest 自己索引的下载文件，目录里已有的书籍不会自动出现在列表中。

BookNest 面向可信私有网络上的单人使用，界面支持简体中文、英文和深浅两种主题。下载后的文件可以在你惯用的阅读器里打开。

## 文档

- [部署与维护](docs/docker.md) · [English deployment guide](docs/docker.en.md)
- [项目架构](docs/architecture.md) · [界面设计规范](DESIGN.md)
- [贡献指南](CONTRIBUTING.md) · [报告安全问题](SECURITY.md) · [更新日志](CHANGELOG.md)

## 许可证与致谢

BookNest 采用 [MIT 许可证](LICENSE)。容器发行版包含未经修改的 [heartleo/zlib](https://github.com/heartleo/zlib) 二进制文件，署名见[第三方版权声明](THIRD_PARTY_NOTICES.md)。请将 BookNest 用于你有权访问和下载的电子书。
