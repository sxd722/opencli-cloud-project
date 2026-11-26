# Composer Flow 0.1 语言规范

本版用于比较同一模型如何描述只读 CLI 组件的数据依赖。程序的结果是一组组件及其订阅关系。组件执行由 Composer 宿主管理。一次程序最多包含四种已披露的 CLI，每种至多出现一次。规范与评测包独立于网页的当前生产协议。

## 1. 示例与含义

```text
films = douban.search("Dune")
detail = douban.subject(films)
```

`films` 声明一张有选中记录的搜索卡。`detail` 订阅该记录。改变所选电影时，宿主将同一来源的 `doubanId` 送入详情命令的 `id`。模型无需拼写这两个字段。

```text
trains = 12306.trains("上海虹桥", "杭州东", "2026-12-01")
prices = 12306.price(trains)
weather = wttr.forecast(destination(trains))
```

`prices` 一次继承所选车次的内部号、起站、终站和日期。`weather` 只订阅终点。即使初始请求的终点字面值与首条结果相同，写死城市和订阅所选终点也是两种行为。

## 2. 文法

以下 EBNF 中，逗号表示连接，方括号表示可选，花括号表示重复。引号包住固定标记。除字符串内部外，标记之间可加水平空白。工具 ID 的点号两侧须紧邻。声明一行一条，忽略空行，接受 LF 和 CRLF。

```ebnf
program     = decision | declaration, { newline, declaration } ;
decision    = ( "clarify" | "unsupported" ), "(", string, ")" ;
declaration = alias, "=", tool, "(", [ argument, { ",", argument } ], ")" ;
argument    = string | alias | projection ;
projection  = ( "origin" | "destination" ), "(", alias, ")" ;
alias       = ( letter | "_" ), { letter | digit | "_" } ;
tool        = site, ".", command ;
site        = lowerOrDigit, { lowerOrDigit | "-" } ;
command     = lower, { lowerOrDigit | "-" } ;
```

标识符使用 ASCII。工具通过完整 ID 匹配，例如 `12306.price`、`github-trending.repos`。字符串使用 JSON 双引号及 JSON 转义，可含中文、空格、逗号、括号或 `@`。数字形状的业务 ID、日期、计数参数等也按签名使用字符串。程序由整段原文构成；Markdown 围栏、注释、尾逗号、任意宿主代码均超出文法。

## 3. 签名、引用和编译

1. 声明按行建立作用域。别名只定义一次。解析完一行才把该别名加入作用域，因此自引用和前向引用均无效。独立分支的声明顺序和别名拼写不影响输出图。
2. 独立读取按披露签名顺序填齐全部槽位。例如 `p = npm.search("yaml")`、`h = bbc.news()`。本版没有演示默认值回填。
3. 裸别名仅能作为首参，代表一个已声明组件的**当前选中实体**。宿主按该对工具的绑定契约一次供应一组输入，其余参数继续按原顺序填入。例如 `npm.downloads(p, "last-week")` 的名称由 `p` 供应，字面值只填时间窗。一个下游可选择一个实体作为整体绑定来源。一个实体可被多个下游引用。
4. 投影占据一个普通输入槽。0.1 定义两种，`origin(t)` 取 `12306.trains.from`，`destination(t)` 取 `12306.trains.to`，均只用于 `wttr.current.location` 或 `wttr.forecast.location`。不接受任意属性访问。实体绑定按两端命令匹配，例如豆瓣 ID 无法供 IMDb 使用。
5. 每个输入最终恰有一个来源。缺参、多参、重复工具、未知工具、错误方向或来源均为编译错误。字面值去除两端空白，按测试宿主约束为 1–160 个字符，拒绝控制字符及以连字符开头的值。日期须为有效的 ISO 日历日期，下载窗口限 `last-week`、`last-month`。
6. `clarify("date")` 表示缺少乘车日。追问代码为 `date/from/to/query`。`unsupported("write")` 表示请求写操作，`unsupported("capability")` 表示缺少满足硬性条件的能力。停止决策独占整个程序。
7. 程序编译成“工具 → 输入 → 字面字符串或来源字段”的图，然后才交给宿主。缩略图、坐标、尺寸、主题等由组件与布局引擎负责。插值、任意计算、循环、流式执行和角色布局留给后续版本。

`contracts.json` 的 `commands` 给出槽位顺序，`bind` 给出实体绑定的逐端口映射，`menus` 固定每题当次允许的 Cards 构造器。这是实验使用的冻结契约。两个投影是实验扩展。

### 本机工作台的实现

网页的 Flow 模式从当前宿主契约生成签名。披露 `12306.price` 时，如候选包含 `12306.trains`，同时给出只传一个选中车次的调用形式；真实的四个输入由宿主展开。两个无依赖的搜索可分别传入同一字面量，同一别名也可被多个下游订阅。停止决策可通过网关的追问或拒绝工具直接返回。

编译前允许去除包住整个程序的一层 Flow 或无标记代码围栏。若一个实体恰好供应下游全部输入，且相同裸别名正好重复了对应端口数，宿主可将其合并一次。两种修复均记录在计划结果中，保留模型原文，再走同一编译与语义复核。缺失或混用的参数仍报错。实验包的严格评分继续按上述原始文法执行。

## 4. 对照格式

三种表示使用同一批请求、候选、固定日期与目标图。以一次 npm 搜索带动两个独立详情为例：

**Flow 0.1**

```text
p = npm.search("marked")
meta = npm.package(p)
daily = npm.downloads(p, "last-week")
```

**SSA-JSON 0.1** 采用有序步骤、具名参数、单赋值别名，`bind` 继承所选实体。参数覆盖绑定属于错误。投影写为 `{"project":"destination","of":"t"}`。停止输出如 `{"clarify":"date"}`。这是一种采纳 Gemini 建议的受限方言。

```json
{"steps":[
  {"as":"p","tool":"npm.search","args":{"query":"marked"}},
  {"as":"meta","tool":"npm.package","bind":"$p"},
  {"as":"daily","tool":"npm.downloads","bind":"$p","args":{"period":"last-week"}}
]}
```

**Cards JSON** 使用项目现有的动态构造器。假设本次候选顺序是 npm.search、npm.package、npm.downloads：

```json
{"name":"cards_1_2_3","args":{"a":{"v1":"marked"},"b":{"on":"a"},"c":{"on":"a","v1":"last-week"}}}
```

Cards 函数名和字母以本次菜单为准。停止输出如 `{"name":"clarify","args":{"reason":"date"}}`。实验统一让模型输出原始文本，从而三个条件都可在同一 Mac 后端上运行。生产环境中 Cards 通常用原生工具调用与严格 schema；这应作为独立实验条件。

## 5. 预期输出与等价性

上述三段的预期语义相同：

```json
{
  "npm.search":{"query":"marked"},
  "npm.package":{"name":{"from":"npm.search.name"}},
  "npm.downloads":{"name":{"from":"npm.search.name"},"period":"last-week"}
}
```

当题目要求两个下游各自独立刷新时，改用 `npm.downloads(meta, "last-week")` 能编译，但会多依赖元数据请求，语义判错。当另一题明确要求用元数据的返回包名时，这条接线才正确。失败来源、刷新顺序和联动关系都是可观察行为，只比较最后屏幕上恰好相同的值会高估正确率。
