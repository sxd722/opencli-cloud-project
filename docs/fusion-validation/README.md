# 融合卡片视觉验收

在本地 Chromium 中打开用户提供的 HTML mock，与真实 OpenCLI 工作台并排检查。mock 的投资、行程、科研、媒体页面用模拟数据。对照项目是信息顺序、空间关系、切换控件、材质和实际可读性。真实卡片随查询结果、可用来源和容器尺寸变化。双实体对比是白皮书新增的布局，原 mock 没有对应页面。[参考文件](https://drive.google.com/file/d/1gQE3hptJ9TxX4F3Or_okIJhI3UsVX5b5/view)

![投资和行程的 mock 与真实结果](reference-comparison.jpg)

## 按场景检查

| 布局 | 真实任务及观察 | 截图 |
| --- | --- | --- |
| 指标走势 | npm 搜 csv，换包后重读七天曲线。另从工作台提交英伟达自然语言原句，DeepSeek 生成 `eastmoney.quote` 和 `eastmoney.kline`。完整投资预设的五项数据均返回，指数带位于走势和新闻之间。 | [浅色紧凑](hero/light.png) · [真实投资预设](market-preset.png) · [本轮生成](live-market.png) |
| 行程票卡 | 北京南到天津，C2551 两条结果分别到天津和滨海。换选后实际票价请求带上滨海，紧凑卡可见二等座，展开列出返回的席别。 | [紧凑](route/light.png) · [展开](route/light-expanded.png) |
| 双实体对比 | 用一个行情命令读取 NVDA 和 GOOG，按代码归位。来源没给齐同币种和同日期时只展示两侧价格。另以固定数据验证货币不同、同币种同日期和单边缺值。 | [行情对比](versus/light-expanded.png) |
| 主从阅读 | arXiv 的 cs.RO 最新论文，左侧点选后右侧加载对应摘要。390px 视口下候选改为横向切换，正文使用整行。 | [展开](reader/light-expanded.png) · [窄屏](reader/mobile.png) |
| 并列看板 | npm 与 crates.io 分别搜索 qrcode，切换一边保留另一边选择。连续验收时出现过单侧真实来源错误，单题重跑后两侧均读取成功。 | [展开](board/light-expanded.png) · [运行记录](board/result.json) |
| 媒体浏览 | B 站雨夜散步。两次选中分别显示不同的真实封面；文字抽屉显示来源返回的作者、时长。 | [紧凑](media/light.png) · [换选后窄屏](media/mobile.png) |

六个场景各保留两种尺寸、深浅主题共 24 张融合截图，另有同计划的原子卡截图。两张总览采用缩略比例，各场景目录内的 PNG 为浏览器原始截图。[浅色总览](light-overview.jpg) · [深色总览](dark-overview.jpg)

## 测试口径

- 六种布局的真实读取与浏览器断言均通过，双站看板用了单题复测。模块入口覆盖走势、研读、对比；单文件入口覆盖行程、看板、媒体。展开、收起、主题和原子视图切换均未增加 OpenCLI 请求。
- 五种布局使用先前真实模型输出重放，双实体对比使用显式双标的测试输入。此外单独从自然语言入口实测 DeepSeek V4.1 Flash 的行情规划。八节点分两页后仍保留八个唯一能力，完整计划从浏览器导出并导入后声明相同。键盘 Esc 收起后焦点回到触发按钮。[边界测试记录](boundaries.json)
- 固定输入覆盖不同币种、单侧缺项、无封面、一个节点出错与另一个节点正常，以及一次注入故障后点「重新读取」恢复。这些用例用来复现边界条件。实时行情及票价截图仅代表采集当时来源返回的内容。
- 原子对照模式的十条自然语言端到端用例 10/10，项目单元测试 37/37。先前视觉基线仍可在工作台手动切换到「原子对照」查看。[十条原子回归记录](fusion-raw-regression/)

使用环境已有的 Playwright 和 Chromium，可分别通过 `PLAYWRIGHT_MODULE`、`CHROMIUM_PATH` 指定路径。服务默认在 8083。运行 `node scripts/verify-fusion.cjs` 验证六场景，传入 `route` 等布局 ID 可单测；`node scripts/verify-fusion-boundaries.cjs` 验证自然语言入口和边界条件。重跑会刷新对应目录的截图和结果。
