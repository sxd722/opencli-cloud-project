# OpenCLI Glass Composer V5 本地验证

后续场景验收时，Chrome 桥接已恢复，IMDb 已完成一次从候选到详情的真实联动。五个新增任务、来源波动与本地模型的规划成绩见[日常场景可行性评估](everyday-evaluation.md)。

## 真实 OpenCLI 接入复测 · 2026-11-26

本轮本机服务为 http://127.0.0.1:8081/ 。8080 仍由原预览进程占用。默认通过同源 Node 服务调用 OpenCLI 1.8.6；离线文件使用模拟模式。顶部数据来源按钮可切换模式。

28 条已登记只读命令中，19 条公开命令均至少取得一次真实记录。浏览器桥接命令有 8 条实际调用时返回 BROWSER_CONNECT，小红书笔记详情等待来自真实搜索结果的签名链接。后续连接 Chrome 后需要重新验证这 9 项。独立 API 检查与真实页面检查分别记录。

| 真实只读命令 | 本机观测 |
| --- | --- |
| `12306.price` | 首列车的指定区间无票价；浏览器改选第二班后取得真实票价 |
| `12306.stations` | 返回 6 条规范化记录 |
| `12306.train` | 返回 29 条规范化记录 |
| `12306.trains` | 返回 6 条规范化记录 |
| `arxiv.author` | 返回 6 条规范化记录 |
| `arxiv.paper` | 返回 1 条规范化记录 |
| `arxiv.recent` | 返回 6 条规范化记录 |
| `arxiv.search` | 返回 6 条规范化记录 |
| `bbc.news` | 返回 6 条规范化记录 |
| `bbc.topic` | 返回 6 条规范化记录 |
| `bilibili.search` | Chrome 浏览器桥接未连接 |
| `bilibili.video` | Chrome 浏览器桥接未连接 |
| `douban.search` | Chrome 浏览器桥接未连接 |
| `douban.subject` | Chrome 浏览器桥接未连接 |
| `eastmoney.index-board` | 返回 3 条规范化记录 |
| `eastmoney.kline` | 返回 1 条规范化记录 |
| `eastmoney.quote` | 返回 3 条规范化记录 |
| `github-trending.repos` | 返回 6 条规范化记录 |
| `google.news` | 返回 6 条规范化记录 |
| `hackernews.search` | 返回 6 条规范化记录 |
| `hackernews.top` | 首次来源网络错误，复测返回 6 行 |
| `imdb.search` | Chrome 浏览器桥接未连接 |
| `imdb.title` | Chrome 浏览器桥接未连接 |
| `wttr.current` | 返回 1 条规范化记录 |
| `wttr.forecast` | 首次来源网络错误，以 Hangzhou 复测返回 3 行 |
| `xiaohongshu.note` | 等待真实笔记链接，尚未验证 |
| `xiaohongshu.search` | Chrome 浏览器桥接未连接 |
| `yahoo-finance.quote` | Chrome 浏览器桥接未连接 |

Playwright 在 Chromium 中打开本机网页，逐一切换四个预设。投资、科研、出行分别选择第二条记录，断言下游调用参数等于选中记录的真实股票代码、论文 ID、车次 ID，切换前后组件矩形相同。影像场景验证了连接错误和等待上游的显示，尚待桥接后实测媒体内容。通过 HTTP 打开独立 HTML 能取得真实行情，直接从磁盘打开时显示离线模式。通过项目自带 19 项测试。

截图：[投资](screenshots/live-market.png)、[科研](screenshots/live-research.png)、[出行](screenshots/live-travel.png)、[影像桥接状态](screenshots/live-media.png)。

## 历史验收：V5 离线基线


2026-11-26，Windows。模块版与独立 HTML 均完成真实 Chromium 操作。最终结果为 **62/62 项通过（100%）**。

| 检查 | 通过 / 执行 | 范围 |
| --- | ---: | --- |
| `npm test` | 19 / 19 | 9 项布局、9 项协议、1 项预览服务。布局测试包括 70 组独立穷举对照和 300 组随机组合，协议测试包括 220 组生成计划往返。 |
| Playwright，模块版 | 21 / 21 | 通过 HTTP 在独立浏览器上下文执行下表各组。 |
| Playwright，独立 HTML | 21 / 21 | 通过本机 `file://` 直接打开构建产物，在新的浏览器上下文重复同一组操作。 |
| 跨版本结果比对 | 1 / 1 | 深比较两版的预设短计划、主题背景色、卡片与组件几何、下游显示内容、三策略的各页成员和完整导出 JSON。 |

## 本机运行环境

- 项目目录为 `C:\Users\bluez\Documents\ChatGPT\cli-composer\opencli-cloud-project`。解压前确认该子目录不存在，在其中初始化独立 Git 仓库。
- 开发服务为 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。8080 启动时可用。本次通过后台 `npm run dev` 启动，监听进程为 Node，PID 为 `35104`。
- 源包为 `~/Downloads/OpenCLI-Cloud-Project.tar.gz`，124025 字节。完整读取 gzip 通过 CRC 检查，解压后原件清单 29/29 项 SHA-256 匹配。压缩包 SHA-256 为 `0cca20d0c08d5d1546d3ee0d4154ad4812a896b6c0bfc0167fbaf86b4d84c1b0`。
- 原始源码提交为 `9ee4be18aeef480a21e4f90c0fe1060b4c2d77c3`。包内 `MANIFEST.sha256` 对应该提交。交付版本可用 `git rev-parse HEAD` 查看。
- Node.js 24.11.1，npm 11.6.2，Playwright Core 1.64.0，Chromium 145.0.7632.6。浏览器工具复用本机安装。应用继续使用离线模拟数据。
- `npm run build:standalone` 成功，修复后的 `dist/OpenCLI-Atomic-Composer.html` 为 152065 字节。该文件由模块重建。

## 浏览器验收

通过界面按钮、节点检查器、详情对话框、计划编辑框和浏览器文件下载／选择器执行操作。几何验证读取浏览器实际渲染的矩形，按卡片左上角计算相对位置。视口为 1500 × 1050，设备像素比为 1，画布使用实际尺寸。

| 每个入口的用例 | 组数 | 操作与结果 |
| --- | ---: | --- |
| 四个预设与双主题 | 4 | 分别点击预设，生成的短计划与仓库相应 JSON 示例一致。切换深浅主题后，计算出的卡片背景色改变，卡片尺寸和所有组件的相对坐标相同。 |
| 选择记录与联动 | 4 | 每个场景选择第二条记录。核对下游检查器的实际参数，并比较选择前后的整页组件位置与尺寸，四次均一致。下表列出具体记录。 |
| 目录添加、删除 | 2 | 从空画布逐项添加全部 28 个 CLI，每次核对节点数和目录选中态。随后逐项删除并核对计数，最后回到空画布。 |
| 四种尺寸图鉴 | 1 | 逐个选中 28 个 CLI，实测 112 个图鉴变体。每个变体都有内容，宽高分别为 50×50、100×50、50×100、100×100 px。 |
| 手动组合 | 1 | 从检查器把个股行情的公司字段绑定至新闻关键词，确认参数变为 NVIDIA。删除连接后该参数恢复可编辑。 |
| 三策略与溢出分页 | 3 | 依次选择联动优先、稳定优先、紧凑优先并重新排布。逐页前进再返回。每种策略下所有 28 个 ID 均恰好出现一次，所有矩形落在 50px 网格内，无重叠、越界和旋转。 |
| 最小包络 | 2 | 单组件在画布实际切换四种尺寸，宿主包络始终与组件等大，最小收缩至 50×50 px。另用 5 个 100×50 px 横条验证形状限制，10 格内容所需最小包络为 12 格。 |
| 短计划编辑与重放 | 1 | 编辑股票列表、新闻字段绑定、查询前缀及竖向尺寸，应用后生成的 JSON 与输入等价。新闻的有效查询为 `QA AMD`。 |
| 非法输入拒绝 | 1 | 分别输入残缺 JSON、未知能力、重复键、非法尺寸、缺失上游、自引用。六次均显示错误，原有计划文本和画布几何保持一致。 |
| 完整计划导入导出 | 1 | 使用真实下载和文件选择器。带有自定义参数、选中记录、竖向尺寸、查询前缀、手动分卡和模拟加载态的计划，在切换预设后重新导入。再次导出与原 JSON 深比较相等。 |
| 浏览器运行检查 | 1 | 全程收集页面未捕获异常和外部 HTTP(S) 请求，两项计数均为零。 |

### 四个预设的实测数据与截图

截图为模块版的完整工作台视口，保留 1× 实际尺寸。深浅色各图均在选择第二条记录前截取，以便比较同一内容。

| 预设 | 卡片宽 × 高 | 选择第二条记录后的观察 | 深色 PNG | 浅色 PNG |
| --- | --- | --- | --- | --- |
| 投资观察 | 200 × 200 px | 选择 GOOG，走势显示 GOOG，新闻查询与标题切换至 Alphabet。 | [深色](screenshots/market-dark.png) | [浅色](screenshots/market-light.png) |
| 科研速览 | 200 × 150 px | 论文详情读取 `demo-paper-02`，技术讨论查询变为 `Generative UI: Efficient Agents`。 | [深色](screenshots/research-dark.png) | [浅色](screenshots/research-light.png) |
| 沪杭出行 | 200 × 150 px | 票价查询使用第二班车 `DEMO000G7505`。两班车目的地相同，当前天气及预报均读取杭州。 | [深色](screenshots/travel-dark.png) | [浅色](screenshots/travel-light.png) |
| 影像发现 | 200 × 200 px | IMDb 收到 `DEMO-TT-02` 并显示 8.9 分。视频与笔记改查「沙丘 · 第二部」，视频详情也显示第二部。 | [深色](screenshots/media-dark.png) | [浅色](screenshots/media-light.png) |

28 个默认尺寸组件放入同一个融合组时，本次三种策略都产生 4 页。联动优先与紧凑优先各页分别有 6、8、8、6 个组件，稳定优先为 6、6、8、8 个。三种策略的最大实测卡片均为 300 × 200 px。

## 发现与修复

**完整计划导入后可能丢失当前选中记录。** 在股票列表改为 `AMD,GOOG,AVGO` 后选中第二项 GOOG，导出计划，切换到默认投资预设，再导入。修复前，再次导出的 `eastmoney.quote.selected` 从 `1` 变为 `0`。

导入后的第一次求值沿用了上一份计划的有效参数，误把载入保存记录识别为当前用户改动查询。文件导入和编辑器重放现在经由同一载入函数，校验成功后清除旧参数缓存，再按新计划渲染。复测中选中项保持为 GOOG，两个入口的完整计划往返均通过。变更位于 `dist/atomic-app.js` 和 `dist/atomic-host.js`，单文件由构建脚本更新。

## 服务管理（PowerShell）

进入项目并启动前台服务。下面的启动块从 8080 起选择可用端口，可在每次启动时重复执行。

```powershell
Set-Location 'C:\Users\bluez\Documents\ChatGPT\cli-composer\opencli-cloud-project'
$env:HOST = '127.0.0.1'
$previewPort = 8080
while (Get-NetTCPConnection -State Listen -LocalPort $previewPort -ErrorAction SilentlyContinue) {
    $previewPort++
}
$env:PORT = "$previewPort"
npm run dev
```

本次后台服务可用以下命令停止。它核对本次监听地址、端口和 PID。重启时，先停止，再执行上面的启动块。以后在前台运行时，在该终端按 `Ctrl+C` 即可停止。

```powershell
Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 8080 -ErrorAction SilentlyContinue |
    Where-Object OwningProcess -eq 35104 |
    ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

重新执行项目自带测试和单文件构建：

```powershell
npm test
npm run build:standalone
```
