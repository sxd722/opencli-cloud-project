# Mindstorms 可编程 Flow

在正在运行的 Composer 中，从「规划方式」选择「Mindstorms · 可编程 Flow」，输入需求后生成。可从「编辑并重放」直接粘贴下例，也可导入 v8 JSON。页面仍以普通 Flow 打开。「返回普通 Flow」会恢复此前的画布，撤销本次程序正在等待的读取。Mindstorms 程序留在本页的独立工作区，重新选择该模式即可回看；刷新页面前可导出计划。旧计划继续使用原来的编解码器。

```text
s = npm.search("YAML parser")
p = enrich(s, npm.package, 6)
r = filter(p, .license == "MIT")
```

## 行、表和输入

- 普通 `npm.package(s)` 只读取选中包。`enrich` 对前 1–6 行分别执行经过许可的实体读取，最多两个并发，共享浏览器已有的四个请求名额。额外字面参数放在上限之后，如 `enrich(s, npm.downloads, 2, "last-week")`。结果继承父行身份与字段，重名字段取子记录值。
- 支持数值输入、逐行投影、筛选、稳定排序、计数、求和、均值、极值和返回全部并列极值的记录。行字段用 `.price` 一类写法，外部标量用前面定义的别名。最后一行代表结果。详情与中间表可以展开、换选。
- 一个程序最多四个读取声明和八个本地声明。批量读取记录来源覆盖数与失败数。统计只覆盖本次已读记录；缺价、除零与空均值返回空。跨已知币种的价格排序和归约会报错。程序限定已注册的 15 个读取工具，覆盖 npm、12306、arXiv、crates、豆瓣、东方财富、Yahoo Finance。可用列取自真实契约。
- 普通 Flow 和 Mindstorms 使用各自的求值器。v8 文档保存 `source`、可选 `inputs` 和 `selection`；用宿主重新读取数据。Mindstorms 的手动刷新会开启新读取周期，服务端正常按自身缓存期限返回结果。
- Mindstorms 现在优先让模型填一张表运算的槽位。根读取、详情工具、筛选条件和算术表达式由模型给出；宿主按签名绑定实体参数，并根据明确措辞校准极值结果、选中或批量范围、可调输入及列名。结构化路径由宿主编译，超出单层详情或单个末步变换时可进入自由 Flow 并接受模型复核。规划输出的 `contract`、`repairs` 和 `attempts` 可用于追踪决定。可通过 `LOCAL_MODEL_BASE` 和 `LOCAL_MODEL_ID` 接入本机 Qwen；未配置时使用已授权的 DeepSeek。

## 真实浏览器记录

| 请求 | 检查到的行为 |
|---|---|
| [查 npm 许可证](verified/npm.json) | 读取六个候选的包元数据，然后在元数据上筛选 MIT。[截图](verified/npm.png) |
| [京沪车次](verified/rail.json) | 读取六个车次的 30 条席别记录，仅在二等座中比较。600 元预算得到 G531、498 元；预算改成 1 元后清空，新增读取为零。[初始卡片](verified/rail-initial.png) · [改预算后](verified/rail.png) |
| [marked 下载均值](verified/downloads.json) | 真实返回七个每日值，由浏览器算出均值。[截图](verified/downloads.png) |
| [人民币换加元](verified/fx.json) | 按来源返回的 0.21 报价，初始 1,000 人民币计算为 210 加元。修改金额无新增读取。[卡片](verified/fx-initial.png) |

模块页和重新构建的单文件页都通过了 v8 导出导入、恢复金额、非法字段报错且保留旧程序，以及返回普通 Flow 恢复原画布的浏览器验证。[回放记录](final/replay.json)

## 首版模型基线

60 条题目通过本地服务的真实规划 API 送入 DeepSeek，生成程序在四组可重复的数据与交互夹具上判分。最终 37/60（61.7%），52 道正例通过 31 道，8 道追问或不支持题通过 6 道。模型获批生成的 41 个程序中，有 10 个未达到严格结果要求。规划中位数 8.51 秒，P90 12.37 秒。初轮 18/60；调整披露与修订路径后用相同题集复验，因此这次提升不能作为新题泛化率。尚未达到 54/60 默认上线门槛，保留独立实验入口。

剩余误差包括把极值数值变成一整行、为筛选结果额外排序、修改指定列名、混用选中读取和批量读取。严格评分同时检查数据、顺序、输入和读取参数。参考解释器的自测为 60/60；宿主与现有项目回归为 67/67。当前机器本地 1234 端口没有模型服务，尚无本轮 Mac Qwen 实测成绩。[最终 60 题结果](../../benchmarks/mindstorms/runs/production.json) · [初轮](../../benchmarks/mindstorms/runs/production-pilot.json) · [可移交的 Mac 压缩包](mindstorms-mac-benchmark.tar.gz)

本轮升级后的逐题归因、通过率、耗时及真实改选记录见[宿主验收复盘](failure-analysis.md)。独立 Mac 实验臂可用[更新后的测试包](mindstorms-host-mac.tar.gz)运行 `node benchmarks/mindstorms/run.mjs table`。

模型评测说明、60 条冻结需求与 Mac 入口位于 [benchmarks/mindstorms](../../benchmarks/mindstorms/README.md)。
