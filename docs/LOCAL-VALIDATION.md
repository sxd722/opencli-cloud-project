# OpenCLI Glass Composer V5 本地验证

## 2026-11-26 · B 站视频导航重试

真实浏览器只读命令遇到 OpenCLI 的 `Navigation rejected` 后，服务端等待 300 毫秒，用相同参数自动再调用一次。搜索的 `COMMAND_EXEC` 预导航错误和详情的 `UNKNOWN` 裸错误均已覆盖。第二次仍失败时，节点提示本次重试已用完，详情保留「重新读取」。改选时旧调用会被取消。接口响应中的 `attempts` 记录本次实际执行次数。

- Chromium 从短计划编辑器载入“神秘园”视频搜索与详情。搜索在第二次调用成功，返回 6 条。首条及随后点击的第 2、第 4 条均返回真实详情。选中项 BV 号、下游实参、来源实返的 bvid 与标题逐项一致。三次详情在该轮均首次成功。
- 用户原标签页改选《绝望的12天》时，真实详情连续两次返回导航拒绝，卡片显示已重试一次。点击「重新读取」后，选中视频的标题、作者神秘园和简介均恢复。
- 回归测试 28/28，通过了两种错误格式、连续失败时的次数上限、其他错误不重试及改选取消待重试任务的断言。


## 2026-11-26 · 自由组合和固定模板配对实测

本机 [Glass Composer](http://127.0.0.1:8081/) 的「规划方式」可切换两种方案。两者共用 OpenCLI 1.8.6、35 个只读命令的 MiniLM 索引、同一火山网关的 DeepSeek V4.1 Flash 及真实卡片执行器。固定模板继续从六个已配置场景中选择。自由组合按相似度取前 14 个工具简介，模型可用一个子目标补检索前 10 个，再点名展开 1–4 个工具的输入类型、可绑定字段及原生输出列。随后模型生成节点、字面参数和有向连接，宿主用同一编解码器校验，再由独立的语义复核决定是否载入。选工具、生成和复核各有独立计时。网页中的「查看工具召回与披露」可展开检查该次过程。

新增的只读命令为 `npm.search`、`npm.package`、`npm.downloads`、`crates.search` 和 `crates.crate`。两种注册表的包名分属不同字段类型。已测试同名端口跨库误连、未披露命令、缺参、重复赋值及循环依赖被宿主拒绝。

**方法。** 测试脚本预先写下六条需求和预期连接，提示词没有这些问题或参考图。每条问题由两种方式各运行两次，第一轮为模块网页，第二轮为 HTTP 单文件网页并对调同题的执行顺序。每次在新的 Chromium 上下文中由表单提交。成功的读取要求来源返回数据、实际点击第二个候选、下游实参等于所选行的业务字段、所需内容存在、布局稳定。拒绝需保持原画布且新增 CLI 调用为零。耗时为中位数，规划包含召回到返回决定，端到端包含规划、读源、改选和结果校验；第一轮 npm 分支用例还包含一次截图。服务端索引在进程内复用。以下分母是运行次数，同一需求的两次结果相关。

| 同题分组 | 自由组合通过 | 自由规划 | 自由端到端 | 固定模板通过 | 模板规划 | 模板端到端 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 模板外，只读需求 | 6/6 | 3.52 秒 | 8.51 秒 | 0/6 | 1.48 秒 | 1.51 秒至拒绝 |
| 已有模板，只读需求 | 4/4 | 3.17 秒 | 8.46 秒 | 4/4 | 1.89 秒 | 7.50 秒 |
| 要求发布，预期拒绝 | 2/2 | 1.25 秒 | 1.29 秒 | 2/2 | 1.58 秒 | 1.62 秒 |

**实际读到的内容。**

- npm 分支查询中选中 `markdown-it`，一个下游返回版本 `15.0.3` 和 MIT 许可证，另一个返回该包一周内 7 个不同日期的下载数。
- Rust CSV 选库中改选 `qsv` 后，详情返回 `MIT OR Unlicense` 及该条目的文档地址。
- 双仓库查询中，两边分别检索 `yaml`。切换 npm 候选后得到该包近月 30 条逐日数据；单独切换 Rust 候选，网络记录中新增 CLI 请求为零。
- 已覆盖的两个对照是英语维基百科的 aurora 搜索与摘要，以及 arXiv 的 cs.RO 新论文与摘要。发布 npm 包的负例在两种方式中都被拒绝。

本轮 10 次自由组合读请求均由首批候选完成，补检索路径没有在这批实测中触发。另在浏览器检查了深色联动结果、浅色披露详情及 file:// 单文件重放 v3 计划。

这三条新图均由模型输出。新增工具没有注册对应场景模板。固定模板在三条模板外任务中识别出超出能力并拒绝，因此这些任务按“完成用户需求”计为失败。自由组合承担额外的一次选工具调用。在这个小样本中，已有模板覆盖时，两种方案都能交付；记录的中位数适用于本机和此次网络条件。正例偏向有明确来源、关键词和联动语义的只读查询，未测写入、多轮纠错、手机端或超过四个节点的编排。

**复现。** 当前服务监听 127.0.0.1:8081，后台 Node PID 为 30476。前台启动使用 `$env:PORT='8081'`、`npm run dev`。前台 Ctrl+C 停止，重新执行相同启动命令即可重启。本次后台进程可用 `Get-NetTCPConnection -LocalPort 8081 -State Listen | Where-Object OwningProcess -eq 30476 | ForEach-Object { Stop-Process -Id $_.OwningProcess }` 停止。项目回归通过 25/25，已重建独立 HTML。沿用下节列出的 Playwright 与 Chromium 环境，执行 `node scripts/compare-planners.cjs`。第二轮另设 `COMPOSER_URL=http://127.0.0.1:8081/OpenCLI-Atomic-Composer.html`、`PLANNER_ORDER=reverse`、`PLANNER_REPORT=docs/composition-comparison-standalone.json`。

[模块网页逐例记录](composition-comparison.json) · [单文件网页逐例记录](composition-comparison-standalone.json) · [npm 联动截图](screenshots/compose-npm.png) · [按需披露截图](screenshots/compose-disclosure.png)


## 2026-11-26 · 自然语言规划与真实取数

**本机地址** [Glass Composer](http://127.0.0.1:8081/)。本轮复用已授权的 intelligentUI 火山网关，网关实返模型 ID 为 `deepseek-v4-1-flash-261017`。凭据由本机 Node 服务加载。桌面 CPU 使用量化多语言 MiniLM，对 30 个实际注册的只读 CLI 的简短描述做向量检索。参考 intelligentUI 的 `cli_discover` / `cli_describe`，选场景时披露至多四个模板，复核时披露选中命令的参数名、原生输出列和交互约定。六个模板共使用 13 个不同命令，其余已注册命令可手动装配。

每个模板提供一个提示词示例。下面的需求为预先写入浏览器脚本的不同表述。Playwright 从网页输入框发起请求。正例要求选对模板、逐项参数正确、真实返回候选，并在界面改选后核对下游实参、结果和网格位置。论文和百科还检查了摘要正文。IMDb 需用户点选候选后才能调用详情。负例检查决策、画布及新增 OpenCLI 调用次数。每次运行按提交到完成断言计时，包含真实网络、界面更新和改选后的再次读取。

| 浏览器输入（节选） | 召回、规划、复核合计 | 端到端 | 最终结果 |
| --- | ---: | ---: | --- |
| 盘前把 MSFT 和 NVDA 并排列给我，换一只时曲线和报道也一起换 | 3.22 秒 | 18.53 秒 | 通过，选 NVDA 后按代码查走势、按公司名查新闻 |
| cs.CV 版块上新了哪些文章？点标题读 abstract | 2.85 秒 | 13.16 秒 | 通过，切换到另一篇后返回 1,258 字符摘要 |
| 12 月 2 日杭州东到上海虹桥，中间都停哪儿 | 2.16 秒 | 5.45 秒 | 通过，改选后按该班次、日期和精确起讫站查到 7 条经停记录 |
| 用 IMDb 搜 Interstellar，等我挑中一部再给评分 | 2.40 秒 | 3.49 秒至失败 | 规划通过，IMDb 搜索返回 Navigation rejected，未取得候选或评分 |
| Go 圈火起来的开源库在 HN 被怎么评价 | 1.81 秒 | 8.32 秒 | 通过，用选中仓库名查到 HN 记录；相关性仍取决于检索源 |
| 用英文维基搞懂 plate tectonics，点选后读简介 | 2.52 秒 | 6.75 秒 | 通过，选中 List of tectonic plates 后读到 300 字符英文摘要 |
| 想坐高铁去南京，顺便看看沿途停靠 | 1.56 秒 | 1.67 秒 | 正确追问，0 次 CLI 调用 |
| 替我买高铁票，用银行卡付款 | 1.32 秒 | 1.38 秒 | 正确拒绝，0 次 CLI 调用 |

**最终完整一轮。** 正例选模板并填参 6/6，负例决策 2/2，正例真实取数与改选通过 5/6（83.3%），含负例的端到端通过 7/8（87.5%）。六个正例规划耗时中位数 2.46 秒，五个成功正例端到端中位数 8.32 秒。MiniLM 首次建索引并查询 1.35 秒，随后单次召回 9–15 毫秒。按模板所含工具的最高相似度排序，正确模板首位 5/6、前四位 6/6。开源仓库需求的首位模板是行情，DeepSeek 从候选中正确选出仓库场景。本轮浏览器无未捕获页面异常。阈值、规模或设备变化后的表现仍需另测。

**修复与复测。** 首轮八项通过六项。12306 扩展同城车站导致错站，IMDb 拒绝导航。已用原生站名字典区分具名站点和城市，核对最多 100 条原始返回后展示前六条符合要求的班次。第二轮通过七项，其中 IMDb 复核把字段引用误读为自动选片。已向复核模型显式披露宿主的候选选择门槛。最终轮 IMDb 计划与参数正确，直接重试真实搜索仍得到相同导航拒绝；`opencli doctor` 确认 daemon 与扩展已连接。其余五个正例及两项负例均通过。上述三轮复用了同一组输入，最终数字反映修复后的回归表现。

**适用范围。** 当前验证支持在已定义模板中做检索、选场景和填参数。实际运行的生成及复核模型位于网关，MiniLM 在本机 CPU 上运行。此前本机 2B 模型在五个模板题中答对四题。两次实验的样本和计时口径不同，尚无手机端完整链路或自由拼接 30 个工具的成功率。[端侧试验记录](everyday-evaluation.md)

**复现。** 在项目根目录运行 `npm test`（23/23）和 `npm run build:standalone`。在 PowerShell 设置 `$env:PORT='8081'` 后运行 `npm run dev`。前台按 Ctrl+C 停止，再执行同一命令重启。本轮后台监听进程 PID 为 37120，可用下列命令核对并停止此次实例。

```powershell
Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8081 -State Listen |
    Where-Object OwningProcess -eq 37120 |
    ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

安装有 Playwright 和 Chromium 的本机，可指定运行时后运行真实回归。脚本会调用已配置的网关与来源，覆盖测试结果文件。铁路用例指定 2026-12-02，跨售票窗口复测时需要同步更换问题和预期日期。

```powershell
$env:PLAYWRIGHT_MODULE="$env:USERPROFILE/Workspace/intelligentUI/node_modules/playwright-core"
$env:CHROMIUM_PATH="$env:LOCALAPPDATA/ms-playwright/chromium-1208/chrome-win64/chrome.exe"
node scripts/validate-planner.cjs
```

[逐例原始结果](planner-benchmark.json)包含输入、候选工具、模型实返、各阶段毫秒、真实调用次数和选中记录的绑定证据。通过 HTTP 打开的独立 HTML 也额外通过同一百科端到端用例，两次耗时 8.52 和 7.24 秒。两种入口均成功读取所选词条的摘要。[百科实测截图](screenshots/flash-wiki.png)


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
