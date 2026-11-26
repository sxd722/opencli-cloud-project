# OpenCLI Glass Composer · 云主机 / Codex 接手版

这是当前 Atomic V5 的独立项目，保留拆分源码、深浅材质、二维布局、短计划重放和28个模拟能力。它不需要 Sites 才能运行。

## 快速开发

需要 Node.js 22 或更高版本；打包时以 Node.js 24 验证。项目没有 npm 依赖，不需要 npm install。

```sh
cd opencli-cloud-project
npm test
npm run dev
```

浏览器打开 http://127.0.0.1:8080 。修改 dist 下的源码，刷新浏览器即可。

如果要让开发进程监听其他地址：

```sh
HOST=0.0.0.0 PORT=8080 npm run dev
```

## 云主机部署：Docker Compose

以下命令在已安装 Docker 与 Compose 的云主机上执行。把 OpenCLI-Cloud-Project.tar.gz 上传到主机后：

```sh
tar -xzf OpenCLI-Cloud-Project.tar.gz
cd opencli-cloud-project
cp .env.example .env
docker compose config --quiet
docker compose up -d
docker compose ps
```

默认发布 8080 端口。通过云主机的 IP 或域名访问该端口；若端口已被使用，在 .env 中修改 PORT。主机的网络入口需允许实际使用的端口。

当前 Compose 使用官方 nginx:stable-alpine 镜像，只挂载 dist 和站点配置。镜像可通过 NGINX_IMAGE 覆盖。初次启动需要拉取镜像，之后服务使用 unless-stopped 重启策略。

### 修改之后如何生效

- 修改 dist/*.js、dist/*.css 或 dist/index.html：浏览器刷新即可。
- 修改 deploy/nginx.conf：先运行 docker compose exec web nginx -t，再运行 docker compose exec web nginx -s reload。
- 修改 compose.yaml 或 .env 的端口：重新运行 docker compose up -d。
- 更新可下载的单文件版本：npm run build:standalone。

### 域名与 HTTPS

若主机已有 Nginx/Caddy/其他反向代理，可以把 BIND_ADDRESS 改成 127.0.0.1，再让已有域名代理到 http://127.0.0.1:8080。域名、证书和端口配置应使用实际主机信息。本包不假定或修改任何现有域名。

### 不使用 Docker

已有静态服务器也可以直接发布 dist/。deploy/nginx-site.conf.example 提供了普通 Nginx 站点配置示例；根据实际目录、域名和端口修改后，先执行 nginx -t，再重载现有 Nginx。

## 让 Codex 继续编辑

让 Codex 打开整个 opencli-cloud-project 目录，并从 AGENTS.md 开始。不要只打开单文件 HTML 作为主要源码。

建议首条任务：

> 这是 OpenCLI Glass Composer。请先阅读 AGENTS.md、README.md 和 docs 中的布局/协议说明。直接修改 dist 下拆分的源码，保持50px网格、300×200px上限、双主题和短计划协议。完成相关验证并重建独立HTML。接下来我要修改：……

建议把这个目录作为一个独立 Git 仓库进行版本管理。包里没有原 Sites 仓库身份或认证信息。

## 文件导航

| 文件 | 用途 |
|---|---|
| dist/index.html | 页面入口 |
| dist/atomic-base.css | 原子尺寸与基础呈现 |
| dist/atomic-material.css | 材质与深浅主题 |
| dist/atomic-app.js | 目录、模拟数据、绑定、组件呈现 |
| dist/atomic-host.js | 布局缓存、主题、模型计划界面 |
| dist/atomic-layout.js | 二维布局算法 |
| dist/atomic-protocol.js | 固定词表与短计划编解码 |
| tests/atomic-*.test.cjs | 18组当前版本布局/协议测试 |
| examples/atomic-v5/ | 四个可导入的短计划 |
| docs/ | 布局与模型协议说明 |
| scripts/serve.mjs | 无依赖本地预览服务 |
| scripts/build-atomic-standalone.mjs | 生成单文件HTML |
| compose.yaml、deploy/ | 云主机静态部署配置 |
| AGENTS.md | Codex接手说明 |

## 迁移已有组合

在原站点击「导出计划」，到新地址点击「导入」。浏览器本地存储按访问来源隔离，新域名不会自动取得原站的组合。

完整计划保留当前节点/参数/尺寸/连接/选中记录及模拟状态；复制的短模型计划只描述能力与绑定。主题、观察缩放和布局策略需要在新站重新选择。

## 当前实现范围

此版本仍使用离线模拟数据与规范化适配契约。迁移后可以继续使用全部装配、布局、主题与重放功能；它尚未执行真实OpenCLI，也没有本地30B推理服务。未来接入真实CLI时，需要另外设计执行服务及其浏览器/登录会话。

## 部署参考

- Nginx 静态文件服务：https://nginx.org/en/docs/beginners_guide.html
- Docker Compose 网络与端口：https://docs.docker.com/compose/how-tos/networking/
- Nginx 官方镜像：https://hub.docker.com/_/nginx/
- 浏览器 localStorage：https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage

