# OpenCLI Composer 能力与端到端案例

截至 2026-11-27，Composer 可以把一句自然语言需求变成可操作的卡片。它从 **59 个来源、194 项只读 CLI** 中选择工具，读取真实数据，并把用户在上游列表里选中的记录传给下游。例如，点选一个 npm 包，可以同时更换许可证信息和最近一个月的下载曲线。[打开本机工作台](http://127.0.0.1:8086/) · [工具目录与逐项验收](public-catalog-validation/README.md)

Flow 规划可在工具召回前通过网页搜索分析用户意图、涉及对象和候选来源。194 项原生命令映射到 195 个卡片入口，其中按所选地点和日期查线下活动的入口复用活动行原生命令。[上海咖啡馆联动与实测](weekend-place-validation/README.md)

MiniLM 先召回来源站点，再给入选站点的命令排序。小红书搜索接正文、搜索接原始媒体、B 站搜索接所选视频均可直接载入，也可以被规划器选中后和其他工具联动。需要查看特定门店实拍时，宿主按选中的门店地址或商圈补搜并核查笔记正文。[真实浏览器验收](weekend-place-validation/branch-release/README.md)

新增的 58 项生活影音工具覆盖 B 站、小红书、携程、大众点评、YouTube 等来源。可组合「搜视频 → 详情或评论」「搜目的地 → 指定日期查酒店」「找餐厅 → 商户详情」「选电影 → 看海报」。来源登录、验证码和媒体可用性按实际返回展示。[本轮实测与截图](LOCAL-VALIDATION.md#生活影音目录与媒体联动)

## 从需求到卡片

| 环节 | 当前能力 |
|---|---|
| 找工具 | 本地 MiniLM 根据中文需求召回首批 14 个候选。DeepSeek 可以针对缺失的子目标补检索一次，再选工具展开详细签名。页面分别显示召回数和展开数。 |
| 生成计划 | 默认的 Flow 自由组合支持 1–4 个工具。模型写工具、字面参数和上游引用，宿主负责匹配字段、检查类型与依赖并编译。也可选择固定模板、卡片构造器或 MLP + DeepSeek 联合规划。 |
| 执行与联动 | 本机 OpenCLI 读取来源。一条选中记录可以驱动多个下游，两个独立列表也可以各自换选。详情可查看实际来源、读取时间和返回记录。部分站点需要 Chrome Browser Bridge。 |
| 呈现与编辑 | 宿主有指标走势、行程票卡、双实体对比、主从阅读、并列看板、媒体浏览六种布局，可搭配 00–04 五种视觉风格。工作台支持深浅色、展开阅读、原子视图对照、编辑与重放短计划，以及导入导出完整计划。通过本机服务访问可用真实数据，直接打开独立 HTML 可用离线演示。 |
| 缓存与恢复 | 相同 CLI 和参数可复用成功结果，并合并同时发出的相同请求。图片复用已解码资源，有直链的媒体可复用播放器。浏览器导航拒绝会自动重试一次；支持替代来源的槽位最多有一个主选和两个有序备选。宿主校验参数与下游依赖后切换，备选耗尽仍可手动重读。 |

[规划与协议验收](flow-validation/README.md) · [六种布局 × 五种风格对照](multiverse-validation/index.html) · [缓存实测](component-validation/README.md)

## 一个完整的例子：选软件包，同时看许可证和下载走势

用户在工作台输入：“npm 上处理时区的包有点多，搜 timezone 吧。我想一边翻候选，一边看当前包的许可证和它最近一个月每天的下载走势。”

DeepSeek 在这次浏览器验收中生成了三行 Flow。

```text
s = npm.search("timezone")
p = npm.package(s)
d = npm.downloads(s, "last-month")
```

这里的 `s` 指搜索列表中**当前选中的包**。浏览器里换选到 `moment-timezone` 后，两个下游都使用了新的包名。详情显示 MIT 许可证，曲线显示该包 30 天的逐日下载量。这次规划用了 3.97 秒，从打开页面到完成读取、换选和验收共 10.34 秒。[浏览器记录](flow-validation/final/fan.json) · [卡片截图](flow-validation/final/fan.png)

## 更多端到端案例

以下是已保存的浏览器操作和来源结果。票价、汇率及耗时取自当次验收。

| 用户想做什么 | 实际执行与页面结果 |
|---|---|
| **人民币换多少加元？** | 召回 14 个候选，展开雅虎财经一个签名，执行 `yahoo-finance.quote("CNYCAD=X")`。适配器当次给出 0.21 CAD 的单位报价；输入 1,000 CNY 后页面显示约 210 CAD，金额变化没有再次请求 CLI。报价可能舍入至两位小数。[重放记录](fx-validation/replay.json) · [截图](fx-validation/conversion.png) |
| **从北京南去天津，点一趟车看二等座多少钱。** | `12306.trains` 的选中记录驱动 `12306.price`。同为 C2551，换选终点由天津变为滨海时，宿主传递内部车号、发到站和日期，二等座由 ¥54.5 更新为 ¥66.5。卡片位置和尺寸保持稳定。[记录](flow-validation/rail-regression/train.json) · [截图](flow-validation/rail-regression/train.png) |
| **给我一张机器人研究新论文卡，点哪篇就读哪篇。** | `arxiv.recent("cs.RO")` 列出论文，`arxiv.paper` 接收选中行的论文 ID。浏览器点第二篇后，阅读区更新为该篇摘要。[记录](flow-validation/final/paper.json) · [截图](flow-validation/final/paper.png) |
| **在 B 站搜「雨夜散步」，换视频时也换封面。** | `bilibili.search` 联动 `bilibili.video`。浏览器核对了两次选中的 BV 号及解码后的真实封面。另一次「神秘园」缓存测试中，首次换选用了 3,369 ms，回到第一条用了 26 ms，后者没有发出 CLI 或图片请求。[换选记录](flow-validation/final/cover.json) · [封面截图](flow-validation/decoded-cover/cover.png) · [缓存记录](component-validation/cache.json) |
| **JS 和 Rust 各搜一次 qrcode，我想分开翻。** | `npm.search` 与 `crates.search` 各自查询。换选左边的 npm 包后，右边的 Rust 选择保持原样，也没有额外请求。[记录](flow-validation/final/dual.json) · [截图](flow-validation/final/dual.png) |
| **给我一个技术社区热帖列表，来源可以换。** | 故障注入测试让首选 `hackernews.top` 返回 502。宿主按候选顺序切到 `hackernews.best`，由真实 OpenCLI 读回帖子，页面显示实际成功的来源。[浏览器记录](../benchmarks/student-flow/local/browser.json) · [切换后截图](../benchmarks/student-flow/local/fallback.png) |

还有两类有意义的结果是**追问和停止**。只给到站与日期时，工作台会追问火车出发地；要求 B 站视频必须按画面中真实转场次数排序时，现有工具缺少逐帧统计能力，工作台说明原因。两次验收的 CLI 调用数都是零。[缺参数记录](flow-validation/final/missing.json) · [硬性条件记录](flow-validation/final/hard.json)

## 怎样理解目前的成功率

- **原 136 项目录的工具接通率。** 136 项命令的强制读取首轮有 124 项取得非空记录，定向复测后，136 项均至少成功读取过一次。这衡量工具链路的可用性。[目录验收](public-catalog-validation/README.md)
- **真实用户流程。** 一组十条自然语言验收覆盖八条出卡、一次追问和一次拒绝，最终连续运行 10/10 通过。另有 TVmaze、NuGet、苹果播客三条浏览器用例，均验证了换选第二条后下游收到的新 ID。样例规模和网络条件限制了这个结果的适用范围。[十题验收](flow-validation/README.md) · [三条换选轨迹](public-catalog-validation/flows.json)
- **端侧规划实验。** 三个 MLP 分别学习选工具、取参数和连上游。提供 18,000 条合成训练需求后，桌面盲测的整图严格正确率为 **47.9%（575/1,200）**，训练未见工具组合为 **0.2%（1/480）**。实验权重单独保存；当前联合模式保留师生两份计划，由 DeepSeek 评审后执行胜出方案。[模型实验与数据](student-scale/README.md)
