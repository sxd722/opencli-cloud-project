# OpenCLI Glass Composer · 云主机 / Codex 接手版

[当前能力与端到端案例](docs/COMPOSER-CAPABILITIES.md)

## 本机真实模式

「载入日常场景…」提供自选股复盘、新论文速读、车次经停、周末选片、开源项目讨论和维基百科速读。可编辑的短计划位于 `examples/everyday/`，运行 `npm run build:standalone` 同步到模块版与单文件版。真实联动和本地模型测试见[场景可行性评估](docs/everyday-evaluation.md)。

本机 Node 预览服务通过已安装的 OpenCLI 1.8.6 执行 136 条只读命令，覆盖 50 个来源。[完整命令清单和实测结果](docs/public-catalog-validation/README.md)。Windows 默认使用 OpenCLIApp 内置包，也可以将 `OPENCLI_PACKAGE_DIR` 指向同版本的 `@jackwener/opencli` 包目录。运行 `npm run dev` 后打开终端打印的本机地址。遇到端口冲突时可设置 `$env:PORT='8081'`。

顶部的数据来源按钮用于切换真实与模拟。节点详情提供来源、读取时间、实际记录和重试入口。9 个浏览器能力还需要 Chrome 中的 OpenCLI 扩展连接本机 daemon，可用 `opencli doctor` 核对。真实媒体预设需手动选定 IMDb 候选影片。直接打开单文件或通过纯静态 Nginx 部署时使用离线模式。详见 [本机实测记录](docs/LOCAL-VALIDATION.md)。


这是当前 Atomic V5 的独立项目，保留拆分源码、深浅材质、二维布局、短计划重放和离线示例数据。它不需要 Sites 才能运行。

画布默认显示融合卡片；卡下的「展开」打开同一记录的阅读视图。「自动」菜单可选适用构图，画布工具栏的「原子对照」可检查原始组件。阅读与对照共享已有查询结果。[视觉对照与截图](docs/fusion-validation/README.md)

融合主卡采用 480px 自适应宽度，高度由实际内容决定。左侧目录可按语义用途或业务领域选择全部 136 项能力。宿主复用近期 CLI 结果和本标签页的图片、播放器；多个标签页共享本机服务中的成功读取，详情的「重新读取」会更新来源数据。[Stitch 组件设计与缓存实测](docs/component-validation/README.md)

## 用自然语言运行真实场景

真实模式默认使用 Flow 自由组合。手动选择「固定模板」后，输入一句话并点「生成并运行」。本地多语言 MiniLM 为 136 条已注册只读命令打分，按工具匹配度选出最多四个模板。Flash 根据候选模板、参数约束和每类一个示例返回结构化选择。宿主填入受信任的连接，向第二次 Flash 调用披露所选命令的原生输入、输出和交互语义。复核通过后浏览器载入计划并调用 OpenCLI。缺少参数时，可在同一输入框补全原句后重新提交。

**Flow 自由组合**让模型按行写声明。比如先写 `a = npm.search("csv")`，再写 `b = npm.downloads(a, "last-week")`。点选某个包时，宿主把它的名称传给下载卡，并用真实逐日数据绘制走势。运行本地服务后，在自然语言输入区选择「Flow 自由组合」即可试用；展开披露记录可见模型原文。[浏览器截图与逐题验收](docs/flow-validation/README.md)

**自由组合**使用同一 MiniLM 索引。DeepSeek 从候选中挑出最多四项只读能力，可补检索一次。宿主用这些命令的契约生成本次可用的卡片组合。模型选择组合、填写字面值，并用 `on` 表达“跟随所选记录”。宿主负责连接字段和检查计划，再做语义复核。在「查看工具召回与披露」中可以对照模型原始选择、宿主展开后的连接和各阶段耗时。

例如选择「自由组合」，输入“在 npm 查 markdown 包，换选时同时看许可证和过去一周的逐日下载量”。新增的五项为 `npm.search`、`npm.package`、`npm.downloads`、`crates.search` 和 `crates.crate`。两种策略的同题实测见 [本机验证](docs/LOCAL-VALIDATION.md)。

固定模板和自由组合都优先交付能完成主要目标的卡片。缺少可选字段或排序时，页面会说明缺项并运行可用部分。明确的硬条件仍参与复核，缺少核心入参时才追问。

同一标签页切回之前看过的结果时，真实模式会按命令和实际参数复用近期成功读取的数据。行情、车次及票价保留 10 秒，视频等详情保留 5 分钟，其他读取保留 1 分钟。详情显示原始采集时间，点击「重新读取」可立即从来源更新。

本机已在 Git 忽略的 `.env` 中配置以下值。启动目录为项目根目录。

| 变量 | 取值 |
| --- | --- |
| `PLANNER_PROVIDER` | `intelligentui` |
| `INTELLIGENTUI_ROOT` | 已授权 intelligentUI 的绝对路径，服务端使用其中的 `server/env.mjs` 加载凭据 |
| `INTELLIGENTUI_MODEL_BASE` | intelligentUI 当前已授权的火山网关 v1 地址，服务端校对该地址 |
| `MINILM_RUNTIME_DIR` | 本机 `@xenova/transformers` 2.17.2 的包目录，或在 Node 模块搜索路径安装此依赖 |
| `MINILM_MODEL_DIR` | 已下载的 `Xenova/paraphrase-multilingual-MiniLM-L12-v2` 目录，含 tokenizer 与 `onnx/model_quantized.onnx` |

模型调用发送原句、模板或命令契约。数据源返回的记录在浏览器执行阶段读取。第一次请求会加载量化模型并建立工具索引。固定模板覆盖上述六个场景。也可以在「规划方式」选「自由组合」，或从完整目录手动装配。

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

> 这是 OpenCLI Glass Composer。请先阅读 AGENTS.md、README.md 和 docs 中的布局/协议说明。直接修改 dist 下拆分的源码，保持原子对照的50px网格与300×200px上限、双主题和短计划协议。完成相关验证并重建独立HTML。接下来我要修改：……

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

纯静态部署使用离线模拟数据与规范化适配契约。迁移后可以继续使用全部装配、布局、主题与重放功能；它尚未执行真实OpenCLI，也没有本地30B推理服务。真实数据请使用本机 Node 服务。

## 部署参考

- Nginx 静态文件服务：https://nginx.org/en/docs/beginners_guide.html
- Docker Compose 网络与端口：https://docs.docker.com/compose/how-tos/networking/
- Nginx 官方镜像：https://hub.docker.com/_/nginx/
- 浏览器 localStorage：https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage

