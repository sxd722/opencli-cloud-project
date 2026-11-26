# Atomic V5：端侧模型的精简装配协议

本协议让模型描述「选哪些能力、传什么参数、哪些字段相连」。尺寸默认值、组件材质、主题、运行状态、二维坐标和分页由宿主负责。

工作台支持从画布反向编码，真实模式也可由 DeepSeek V4.1 Flash 选择场景并填写参数，宿主根据模板生成同一协议的计划。v1 固定原有 28 个命令。v2 新增 `wiki.search` 和 `wiki.summary`，用上游的 `title` 驱动摘要并保留 `lang`。v3 增加 npm 与 crates.io 的五个命令，以 npmName 和 crateName 区分两种包标识。v4 新增 101 条只读 OpenCLI，使用完整命令名作为别名。例如 `tvmaze.search` 的 `id` 与 `tvmaze.show` 的输入同为 `tvmazeId`；NuGet 的同名字段类型是 `nugetId`。宿主在编译时检查来源实体类型。编码器选择能表达所用节点的最低版本。固定模板和自由生成的工具图均使用同一编解码器。模型和真实来源的耗时记录在 [本机验证报告](LOCAL-VALIDATION.md)。

## 1. 输出是一段短 JSON

投资观察预设的完整精简输出为：

```json
{"v":1,"n":{"em.quote":{},"em.kline":{"symbol":"@em.quote.symbol"},"em.index":{},"news":{"keyword":"@em.quote.company","$s":"2x2"},"bbc.topic":{}}}
```

这段计划选择五个能力，将当前选中股票的 `symbol` 传给走势，将 `company` 传给新闻关键词。`news` 覆盖默认尺寸，使用 `2x2`。没有 `x/y`、HTML、CSS 或新闻响应。

空对象 `{}` 表示采用双方共享的固定默认参数与尺寸，并不表示「模型已经根据用户意图推导出这些参数」。实际业务请求需要明确的公司、地点、日期或检索词时，应显式传入。

对应可重放文件：

- `examples/atomic-v5/market.json`
- `examples/atomic-v5/research.json`
- `examples/atomic-v5/travel.json`
- `examples/atomic-v5/media.json`

## 2. 字段与语法

| 位置或语法 | 含义 | 约束 |
|---|---|---|
| `v: 1` | 协议与 manifest 版本 | 固定对应 `atomic28-1` |
| `n` | 所选能力对象 | 键为固定 alias；每条命令最多出现一次 |
| `n.alias.参数名` | 输入参数 | 使用 manifest 里的实际逻辑参数名；不接受未知参数 |
| `"@alias.field"` | 引用上游选中记录的字段 | 上游必须出现在 `n` 中，字段存在、类型兼容 |
| `"@@文本"` | 以 `@` 开头的字面量 | 解析时移除第一个 `@`，不创建连接 |
| `{"ref":"@alias.field","pre":"...","post":"..."}` | 引用前后加查询文本 | 只用于 `query` 类型；空前缀、后缀可以省略 |
| `$s` | 覆盖默认尺寸 | `1x1`、`1x2`、`2x1`、`2x2` |
| `g` | 融合方式 | 默认 `all` 可省略；也支持 `links`、`separate`、`manual` |
| `$c` | 手动卡片组名 | 默认 `A` 可省略；只有 `g: "manual"` 时决定当前视觉分组 |

尺寸标签统一采用**高 × 宽**：`1x2` 是宽 100px、高 50px；`2x1` 是宽 50px、高 100px。一个原子格为 50×50px，单张宿主卡片的包络不超过 300×200px。

例：为英伟达新闻增加查询前后缀。

```json
{"v":1,"n":{"em.quote":{"symbols":"NVDA"},"news":{"keyword":{"ref":"@em.quote.company","pre":"latest ","post":" earnings"}}}}
```

例：检索字面字符串 `@NVIDIA`，而不是把它当成字段引用。

```json
{"v":1,"n":{"news":{"keyword":"@@NVIDIA"}}}
```

例：两张独立的手动卡片。

```json
{"v":1,"n":{"weather":{"location":"上海","$c":"出行"},"douban.search":{"query":"银翼杀手","$c":"电影"}},"g":"manual"}
```

卡片分组只影响视觉布局；跨卡片的数据连接仍然保留。

## 3. 省略默认值的前提

`v:1` 固定了 28 条能力的 alias、输入名称及类型、输出字段及类型、默认参数和默认尺寸。`atomic-protocol.js` 内保留了一份固定契约；宿主 catalog 的相关字段发生变化时，v1 编解码会拒绝继续使用旧协议，要求升级版本。

只有模型和宿主都拿到了**相同、已固定的 manifest**，才能省略默认值。若模型没有看到默认值，`{}` 不具备完整语义；若宿主默认值悄悄变化，同一段输出也不应得到不同的能力调用。

当前示例的部分固定默认值如下，它们属于演示场景：

| 场景 | 固定默认输入 |
|---|---|
| 投资观察 | `NVDA,GOOG,AVGO`；新闻默认关键词 `NVIDIA` |
| 科研速览 | 检索词 `Generative UI` |
| 沪杭出行 | 上海虹桥 → 杭州东；日期 `2026-12-01` |
| 影像发现 | 豆瓣、B站、小红书的默认检索词为 `沙丘` |

真实日期和用户指定的查询词应显式传入。例如，下面明确指定一个示例出行日期；宿主不能把「明天」永久解释为 manifest 中的默认日期。

```json
{"v":1,"n":{"rail.search":{"from":"上海虹桥","to":"杭州东","date":"2026-12-05"},"rail.price":{"train-no":"@rail.search.train_no","from":"@rail.search.from","to":"@rail.search.to","date":"@rail.search.date"}}}
```

被绑定覆盖的旧静态参数、当前选中行、加载/失败状态、当前页码和主题都属于宿主或编辑器状态，不进入这份模型声明。需要恢复完整编辑器状态时，使用完整宿主计划导出。

## 4. 模型与宿主的分工

宿主先按用户场景提供较小的候选能力集合及其类型契约。模型选择 alias、填写必要参数，并声明字段引用；只有确有必要时覆盖组件尺寸。宿主接收后，解析 JSON，校验白名单、类型、引用与有向无环关系，再组织能力调用与二维布局。

当前解析器拒绝未知命令、参数、字段、尺寸、重复 JSON 键、数组或非法对象参数、同一参数的多个上游以及循环依赖。`@alias.field` 是声明引用，不是 JavaScript 或 shell 表达式。

类型允许同类型连接；此外，`author/station/location/security/trainCode` 可以转为 `query`，`security` 可以转为 `securityList`，`station` 可以转为 `location`。前后缀仅用于 `query`，不修改影视 ID、视频 ID 或车次 ID。

建议给端侧模型的简短指令为：

```text
依据用户需求和已提供的 atomic28-1 候选清单，只输出一个 {"v":1,"n":{...}} JSON。
选择候选 alias，填写必要参数；联动用 "@alias.field"。仅在双方共享默认值适合本请求时省略参数，真实日期和用户查询应明确。
不输出 x/y、主题、HTML、CSS、响应数据、解释或推理文本；宿主负责校验、执行与布局。
```

这段指令须与相应候选清单一起提供。`AtomicProtocol.schemaText(catalog)` 可导出当前完整规则与字典，`dictionary(catalog)` 则返回结构化词表。正式接入模型时，可由宿主只提供本轮相关候选，减少输入范围；这一点与减少输出长度应分别衡量。

## 5. 字符与字节的公平比较

本表的展开基线直接来自当前 `dist/atomic-host.js` 的 `expandedDeclaration()`：

```js
{
  nodes: S.nodes.map(n => ({
    id: n.id,
    size: n.size,
    args: n.args,
    ...(S.group === 'manual' ? {card: n.card} : {})
  })),
  links: S.links,
  group: S.group
}
```

基线只包含声明所需的节点、参数、连接与分组，不包含响应数据、运行状态、当前选中行或预设名称。两侧均使用 `JSON.stringify` 的单行形式，不计算展示缩进和文件末尾换行。字符数按 Unicode 码点计数，字节数按 UTF-8 计数。

| 预设 | 精简字符 | 展开字符 | 字符减少 | 精简 UTF-8 字节 | 展开 UTF-8 字节 | 字节减少 |
|---|---:|---:|---:|---:|---:|---:|
| 投资观察 / market | 147 | 576 | 74% | 147 | 576 | 74% |
| 科研速览 / research | 130 | 515 | 75% | 130 | 515 | 75% |
| 沪杭出行 / travel | 240 | 952 | 75% | 240 | 988 | 76% |
| 影像发现 / media | 233 | 755 | 69% | 233 | 767 | 70% |

这四个精简示例的输出值主要由英文 alias 和引用组成，而中文地点与检索词被固定默认值省略，因此其字符数和字节数相同。真实请求加入中文地点、日期或查询后，长度会变化。

**这些比例不等于 token 节省比例，也不代表端到端成本或延迟下降比例。** 要得到 token 数，必须用拟部署的 30B 模型 tokenizer 分别编码两种声明。还应单独记录系统提示、候选字典、用户请求、历史上下文及输出的输入/输出 token 数。候选字典与共享默认值没有消失，只是从每次输出移到了宿主契约和模型输入；是否能缓存、缓存是否命中，需要在真实部署中验证。

建议比较四个维度：输出 token 数、包括候选词表在内的总 token 数、合法计划成功率、完成联动任务的端到端延迟。不要把宿主反向编码的成功率当作 30B 模型的生成成功率。

## 6. 编码取舍与后续方向

本版使用可读短 alias 和标准 JSON。省略重复默认值、把连接内嵌到输入参数里，能直接减少模型重复描述；数字命令 ID、位打包和依赖位置的长元组虽然可能进一步缩短字符，却会增加查表、错位和版本解释负担。对 30B 模型，应以可理解、可约束、可校验的输出为优先，而不是最短字符串。

当前固定模板由宿主展开为节点与绑定。自由组合由模型在已披露工具中生成节点和连接，经同一协议校验后交给宿主执行。两种方式已用同一组自然语言需求进行了配对测试，详见本机验证报告。

## 7. 代码入口

```js
AtomicProtocol.encode(S, catalog);              // 紧凑 JSON 对象
AtomicProtocol.stringify(S, catalog);           // 单行 JSON
AtomicProtocol.decode(rawText, catalog);        // 校验并还原规范化宿主计划
AtomicProtocol.dictionary(catalog);             // 结构化 alias / 类型 / 默认值字典
AtomicProtocol.schemaText(catalog);             // 规则与完整词表文本
```

接收用户或模型文本时，应把原始字符串交给 `decode`。如果先 `JSON.parse` 再只传解析对象，JSON 中的重复键已经被丢弃，无法再执行重复键检查。
