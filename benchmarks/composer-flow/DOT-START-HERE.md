# Dot → Mac · Composer DSL 第二轮

目的：用上一轮同一台 Mac 上的 Qwen3.8-27B-4bit，区分宿主容错带来的收益与绑定签名改写带来的收益。请在解压后本目录执行。需要 Python 3.9+ 标准库；直接复用上轮的本地 oMLX，不安装依赖。题目、提示、评分器和参考输出已冻结。被测模型只接收脚本生成的 system/user 消息。

## 1. 验包和自检

```sh
shasum -a 256 -c SHA256SUMS
python3 -B selftest.py
python3 -B round2.py check
```

## 2. 离线重放上一轮的 192 条原始输出

```sh
prev="$HOME/Workspace/Codex/outputs/qwen38-dsl-eval-2026-11-26"
out="$HOME/Workspace/Codex/outputs/qwen38-dsl-round2-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$out"
python3 -B round2.py replay --file "$prev/main/results.jsonl" --out "$out/replay"
```

如果上次目录移动过，定位真实的 main/results.jsonl 后替换路径。未找到时记录“原文重放缺失”，仍可独立进行本轮新推理。重放核对 192 个题目／格式／轮次以及原始严格分数，再比较 strict 和 assisted。容错只处理整个 JSON 围栏、合法投影引用的多余美元符号、以及契约唯一确定的重复整实体绑定。

## 3. 同机新推理

默认端点为 `http://127.0.0.1:8096/v1`，模型 ID 为 `Qwen3.8-27B-4bit`。核对服务和上轮的量化、推测解码及缓存设置，记录硬件、后端版本和实际思考模式。请求使用 chat_template_kwargs.enable_thinking=false，温度 0，非流式，输出上限 512。先跑 3 条预热；如果上轮本地启动器使用不同的关闭 thinking 参数，请核对后端实际接受的设置并记录差异，再进行可比实验。

```sh
python3 -B round2.py smoke --out "$out/smoke"
python3 -B round2.py run --repeat 3 --out "$out/main"
```

三个条件按轮打散：原 Flow 提示、Flow 整实体签名提示、原 Cards 菜单。新 Flow 只把允许绑定的边披露为“一个所选实体参数 + 剩余字面参数”；独立调用的原始签名、语言、评分器均相同。只改披露方式，不加第二个示例。4 道旧题用于回归，8 道新共同题比较三种条件，2 道新的起点／终点投影题比较两种 Flow。每轮 40 次，正式共 120 次。投影不计入 Cards 分母。SSA 使用上轮原文做宿主重放，本轮正式推理集中预算比较 Flow 与 Cards。

## 4. Dot 回传

请将报告命名为 `REPORT.md`，给出三组题各自的分母、严格正确和辅助正确数、各规则修复次数与“修后可编译但语义仍错”的案例。对需要追问／拒绝却生成了计划的题单列原文；出现合法但接错父节点、混淆起终点时展示对应连接。对照中位耗时、输入／输出 token、同题配对独赢数，注明三轮中原文是否相同，勿将重复轮次当作新的独立题。检查 results.jsonl 的 served_model、returned_reasoning、finish 和 received。保留原始结果，服务故障和截断单列，不重写回复或补做语义重试。

把报告放在输出根目录，将整个目录打包交回，至少包含 main/config.json、main/results.jsonl、main/summary.md、smoke/ 和已有的 replay/。可使用：

```sh
(cd "$(dirname "$out")" && ditto -c -k --keepParent "$(basename "$out")" "$(basename "$out").zip")
```

包内 `prior/` 存放上轮 Mac 报告、结果图及宿主容错评审供 Dot 查看。`SPEC.md` 是语言契约，`README.md` 是第一轮实验说明。第二轮入口以本文件为准。
