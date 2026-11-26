# 136 项只读 OpenCLI 的本机验收

[打开 Composer](http://127.0.0.1:8084/)。真实模式可以按完整命令名、中文标签或来源查找工具，默认使用 Flow 自由组合。原有六个固定模板可手选。

| 检查 | 结果 |
|---|---|
| 正式目录 | 原有 35 项，新增 101 项，共 136 项、50 个来源 |
| 强制读取首轮 | 新增 92/101，原有 32/35，合计 124/136（91.2%）取得非空记录 |
| 复测 | 9 个新增项恢复。原有项中 2 个网络请求恢复，修复 1 个上游 ID 解析问题。按不同命令去重，136/136 都有至少一次非空结果 |
| MiniLM 召回 | 8 条中文需求，每题预期工具均进入首批 14 个候选。样例包含明确平台名、仅描述品类和原有工具的需求 |
| DeepSeek + Flow | 3/3 浏览器用例通过。每题均提交自然语言、运行首读、点击第二条候选、检查下游实参及返回记录 |
| 宿主与协议 | 模块及独立 HTML 的 HTTP 入口均显示 136 项，支持完整命令名搜索。单元与服务测试 40/40 |

批量调用显式传入 `refresh: true`，绕过 Composer 的结果缓存。站点和 OpenCLI 适配器仍可能有自己的缓存。浏览器三题使用产品正常的缓存策略。记录覆盖本机运行时、本轮输入和当前站点状态。

### 入选过程

OpenCLI 1.8.6 的本机清单包含 315 个标记 public、read 的原生命令。本轮挑选 111 个此前未接入的候选，97 个首轮有数据。换用真实搜索结果里的播客、问答 ID，并对网络失败项补测，共 101 个入选。10 个暂缓项包括返回 404 的 Bloomberg green、收到非 JSON 的 DBLP search/venue、未完成加载的 IMDb reviews、返回 429 的 OpenAlex search、无结果的 Rest Countries country/region，以及当时网络失败的 Steam app/search/top-sellers。[候选首轮](reads.json) · [候选补测](retry.json)

正式目录复跑时，发现小红书搜索结果改用 `/search_result/<id>`。宿主现可从这种路径提取笔记 ID，带签名的原链接留在本机服务。补测中搜索和详情均取得记录。[新增全量](active.json) · [新增复测](recheck.json) · [原有全量](legacy.json) · [原有复测](legacy-recheck.json)

### 自然语言到卡片

| 操作 | 模型规划耗时 | 切换后的下游输入 |
|---|---:|---|
| 在 TVmaze 搜 Sherlock，选不同版本读剧情 | 5.08 秒 | 335 → 77427 |
| 在 NuGet 查 JSON 包，选包看版本与许可证 | 3.56 秒 | Newtonsoft.Json → System.Text.Json |
| 在苹果播客搜 design，选节目看单集 | 3.55 秒 | 1266839739 → 1604892683 |

规划耗时含 MiniLM 召回、DeepSeek 选择工具、生成 Flow 及复核。来源执行和用户换选耗时另计。新增命令的数据若超过 60 行，详情注明总数并显示前 60 行。协议 v4 使用来源实体类型检查连接，同名的 TVmaze ID 和 NuGet ID 无法互接。[生成与联动记录](flows.json) · [召回排名](recall.json) · [剧集截图](drama.png) · [NuGet 截图](nuget.png) · [播客截图](podcasts.png)

### 正式清单

| 来源 | 命令 |
|---|---|
| 12306 | `price`, `stations`, `train`, `trains` |
| 36kr | `hot`, `news`, `search` |
| aibase | `news` |
| apple-podcasts | `episodes`, `search`, `top` |
| archive | `item`, `search` |
| arxiv | `author`, `paper`, `recent`, `search` |
| bbc | `news`, `topic` |
| bilibili | `search`, `video` |
| bloomberg | `businessweek`, `economics`, `industries`, `main`, `markets`, `tech` |
| chess | `games`, `stats` |
| coingecko | `categories`, `coin`, `exchanges`, `global`, `top`, `trending` |
| crates | `crate`, `search` |
| dblp | `paper` |
| devto | `latest`, `read`, `tag`, `top` |
| dictionary | `examples`, `search`, `synonyms` |
| dockerhub | `image`, `search` |
| douban | `search`, `subject` |
| duckduckgo | `suggest` |
| eastmoney | `index-board`, `kline`, `quote` |
| flathub | `app`, `search` |
| gitee | `search`, `trending` |
| github-trending | `repos` |
| google | `news` |
| gov-policy | `recent`, `search` |
| hackernews | `ask`, `best`, `jobs`, `new`, `read`, `search`, `show`, `top` |
| hf | `datasets`, `models`, `paper`, `spaces`, `top` |
| homebrew | `cask`, `formula`, `popular` |
| imdb | `search`, `title`, `top`, `trending` |
| juejin | `hot`, `recommend` |
| lichess | `top`, `user` |
| lobsters | `active`, `hot`, `newest`, `tag` |
| maven | `artifact`, `search` |
| mdn | `search` |
| npm | `downloads`, `package`, `search` |
| nuget | `package`, `search` |
| oeis | `search`, `sequence` |
| openalex | `work` |
| packagist | `package`, `search` |
| pypi | `downloads`, `package` |
| rfc | `rfc` |
| rubygems | `gem`, `search` |
| stackoverflow | `bounties`, `hot`, `read`, `related`, `search`, `tag`, `unanswered` |
| tvmaze | `search`, `show` |
| v2ex | `hot`, `latest`, `node`, `nodes`, `replies`, `topic` |
| weread | `ranking`, `search` |
| wikidata | `entity`, `search` |
| wikipedia | `page`, `random`, `search`, `summary`, `trending` |
| wttr | `current`, `forecast` |
| xiaohongshu | `note`, `search` |
| yahoo-finance | `quote` |

### 复跑

在仓库根目录执行。使用 `PLAYWRIGHT_MODULE` 和 `CHROMIUM_PATH` 可指定本机的 Playwright 与 Chromium。批量读取会访问实际来源。

```powershell
$env:COMPOSER_URL='http://127.0.0.1:8084'
node scripts/verify-public-catalog.mjs active
node scripts/verify-public-catalog.mjs legacy
node scripts/verify-public-catalog.mjs recheck
node scripts/verify-public-catalog.mjs legacy-recheck
node scripts/verify-public-recall.mjs
node scripts/verify-public-flow.cjs
npm test
```
