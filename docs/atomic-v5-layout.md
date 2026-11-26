# Atomic V5 二维布局

实现：`dist/atomic-layout.js`。宿主负责页面归属、二维坐标和包络尺寸；端侧模型不需要生成坐标。

## 固定约束

每格为 **50 × 50px**，每页最大 **6 列 × 4 行，即 300 × 200px**。尺寸标签按“行 × 列”解释，矩形不旋转、不缩放、不重叠、不越界。

| 标签 | 宽 × 高（格） | 宽 × 高（px） |
|---|---:|---:|
| `1x1` | 1 × 1 | 50 × 50 |
| `1x2` | 2 × 1 | 100 × 50 |
| `2x1` | 1 × 2 | 50 × 100 |
| `2x2` | 2 × 2 | 100 × 100 |

内容不足时，页面收缩到可容纳本页组件的最小面积包络，宽高仍为 50px 的整数倍。最小面积不一定等于组件面积之和：例如 5 个横向 `1x2` 共占 10 格，但无法填入 5 × 2 的包络，在当前宽高上限内需要 12 格包络。

## API

浏览器加载脚本后使用 `globalThis.AtomicLayout`；Node ESM 可以 `import './dist/atomic-layout.js'` 后读取同一全局对象。文件也支持 CommonJS 包装环境。

```js
const pages = AtomicLayout.paginate(groupNodes, {
  links: linksForComposition,
  previous: previousPagesForThisGroup,
  policy: 'balanced'
});

const page = AtomicLayout.pack(groupNodes, {
  links: linksForComposition,
  previous: previousPagesForThisGroup,
  policy: 'stable'
});
```

`items` 必须是含唯一字符串 `id` 与合法字符串 `size` 的数组；其他字段会保留在返回对象中。连接使用 `{from, to}`，也兼容 `{fromNode, toNode}`。不属于当前输入集合的连接、以及自连接，不参与本次排布。

`pack()` 返回一页，不能装入单页或输入为空时返回 `null`。`paginate()` 返回页面数组，空输入返回空数组。重复 ID 或非法尺寸直接报错。`policy` 可选 `balanced`、`stable`、`compact`；缺省或非法值按 `balanced` 处理。

```js
{
  w: 4, h: 3,             // 包络格数，乘 50 得到 px
  area: 10,               // 组件实际占用格数，不是包络面积
  items: [
    { id, size, /* 原字段 */ x, y, w, h }
  ],
  metrics: {
    policy,
    usedCells, envelopeCells, emptyCells, fillRatio,
    connectedPairs, adjacentPairs, linkDistance, movement,
    exactMinimumArea: true,
    globallyOptimalPlacement: false,
    boundedOptimization: true,
    candidateCount, shapeSearchStates, optimizationStates,
    searchBudgetReached, score
  }
}
```

经 `paginate()` 返回的每页指标还包括 `page`、`crossPageLinks`、`paginationOptimal:false`。页面数组自身的 `pages.metrics` 包括：

```js
{
  pageCount, usedCells, envelopeCells, fillRatio,
  crossPageLinks, bindingCount,
  exactMinimumAreaPerPage: true,
  paginationOptimal: false,
  boundedOptimization: true,
  method
}
```

`crossPageLinks` 按实际绑定条数计算；同一对 CLI 绑定多个字段会计为多条。各页的跨页数包含与该页相接的绑定，因此把所有页的跨页数相加，会将每条跨页绑定计两次。`pages.metrics` 是数组的附加属性，不会被 `JSON.stringify(pages)` 自动序列化；若需要导出指标，应显式放入对象。

## 求解阶段与保证

### 1. 精确确定最小包络面积

枚举所有不超过 6 × 4 的候选包络，按面积递增检查。可行性求解使用 24 位占用位图与四种尺寸的剩余数量，不枚举同尺寸 CLI 的身份排列。

在首个未处理格上，完整分支只有两类：从这里放入一个尚未使用的矩形，或者将该格留空。对无法完成的“占用位图 + 剩余形状数量”状态记忆化；剩余形状全是 `1x1` 时直接填充。首次可行面积即为当前页的精确最小面积；保留该面积下的所有可行宽高，供后续比较。

这一阶段没有启发式搜索预算截断，因此 `exactMinimumArea:true` 仅承诺**给定本页成员时的包络面积最小**。

### 2. 有界改善关系、稳定性和视觉形状

在最小面积的包络中有限枚举形状模板，补充水平/垂直镜像，然后把 CLI 分配到相应尺寸的槽位。通过最多四轮同尺寸身份交换降低软代价；交换不会改变合法几何。

默认每个包络枚举最多 10 个基础模板、2,500 个模板搜索状态；镜像去重后最多保留 20 个模板。可在 API 传入 `templateLimit`（上限 24）与 `searchBudget`（上限 20,000）调整此阶段预算。预算只限制软目标优化，不影响第一阶段的最小面积与可行性保证。

同面积布局的总分越低越好：

```text
score = graphWeight × graphCost
      + historyWeight × movement
      + aspectWeight × aspectCost
      + orderWeight × readingOrderCost
      + holesWeight × holeCost
```

| 策略 | 关系 `graph` | 位移 `history` | 形状 `aspect` | 阅读顺序 `order` | 留空 `holes` |
|---|---:|---:|---:|---:|---:|
| `balanced` 联动优先 | 5 | 2 | 7 | 0.025 | 0.4 |
| `stable` 稳定优先 | 2 | 12 | 5 | 0.02 | 0.4 |
| `compact` 紧凑优先 | 0.5 | 0.25 | 12 | 0.08 | 1 |

各项按当前实现定义：

- **关系代价**：关联组件中心的曼哈顿距离，加上向上逆读的 `0.35 × 行差`，以及同一行向左逆读的 `0.2 × 列差`。同一有向 CLI 对有 `c` 条绑定时，权重为 `1 + 0.2 × min(4, c − 1)`，避免多字段绑定完全支配排布。
- **历史位移**：有历史位置的组件左上角曼哈顿位移之和，单位为格。
- **形状偏好**：`abs(log((w / h) / 1.5))`，偏好接近 3:2 的包络。它是软偏好，不能压过更小的可行面积。
- **阅读顺序**：输入序号的归一化位置与槽位按行扫描位置的差值绝对值之和。
- **留空代价**：每个空格有 `0.015 × (包络格数 − 行扫描序号)` 的代价；左右都被占用或上下都被占用的空格再加 1，减少内部空洞。

这一步是有限模板与局部交换优化，**不保证关系代价全局最优**。固定输入、连接、策略和历史位置时结果确定。

### 3. 图关系优先的启发式分页

尽量让能装入一页的小连通子图保持完整；过大的连通子图按已入页邻居数量优先拆分，每次插入都检查真实形状可行性。随后采用关系亲近度与已占面积结合的 best-fit 放入页面，并合并仍可合并的页。`stable` 先尝试保留已有页面归属。

分页保证每个 CLI 恰好出现一次、每页几何合法；**不保证全局最少页数，也不保证全局最少跨页连接**。每页成员确定后，其包络面积仍由第一阶段精确计算。

## 历史与缓存

`previous` 支持上一轮页面数组、扁平的已布局 item 数组、`id → position` 对象或 `Map`。推荐按可视分组保存上一轮页面数组，这样页面序号与该分组中的页面归属一致。传入全局扁平坐标时，模块仅按本次 item 的 ID 使用位置，但通常缺少可供稳定分页复用的分组页码。

宿主的布局缓存键应包含节点 ID、尺寸、连接、可视分组和布局策略。价格、新闻内容、当前记录、加载状态、焦点、dark mode 与显示倍数不应进入几何缓存键。仅这些内容变化时直接复用坐标；增删组件、改尺寸、改连接或切换布局策略时重新求解。“重新排布”清除对应历史位置与几何缓存。

缓存应只保存几何信息，或在每次渲染时按 ID 合入当前节点对象；返回 item 携带的是求解当时的 `args/state/selected`，不能把这些业务数据随旧布局一起固定。

```js
const liveById = new Map(currentNodes.map(node => [node.id, node]));
const renderItems = cachedPage.items.map(slot => ({
  ...liveById.get(slot.id),
  x: slot.x, y: slot.y, w: slot.w, h: slot.h
}));
```

## 验证

```bash
node --test tests/atomic-layout.test.cjs
```

当前共 9 个测试组：

1. 尺寸约定、空输入、超出单页、重复 ID、非法尺寸与策略回退。
2. 条形方向、奇偶约束，以及面积够但形状无法填入的情况。
3. 70 例与独立穷举矩形放置算法比对最小面积。
4. 300 组随机组合：全部保留、无重叠、无旋转、无越界、输入不被修改。
5. 28 个命令分页保留全部 ID，小连通子图尽量保持同页。
6. 必须分页时跨页绑定计数正确。
7. 相同结构忽略数据变化的确定性，以及稳定策略保留同面积旧位置。
8. 关联组件的相邻性。
9. 24 个 `1x1` 的形状求解仅需一个状态，不进行身份全排列。

精确搜索仅用于固定 24 格的小布局，软优化有状态预算，形状与模板缓存分别最多 512 项。若以后显著放大单卡网格，应重新选择适合更大规模的装箱算法，不应把当前固定规模下的性能直接外推。
