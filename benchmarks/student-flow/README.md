# 手机需求的三头 Flow 学生

[手工训练集与已确认的 Flow 标准答案](manual/README.md)

在真实数据模式选择“MLP + DeepSeek 联合规划”。服务先用现有多语 MiniLM 检索 14 个命令。学生复用本机量化编码器，Python 桌面进程常驻，用词元位置和原文跨度恢复参数。命令目录与编码器都做版本校验。三个打分头各有一个 128 单元隐层，分别学习工具及备选排序、参数区间和合法连接。DeepSeek 使用既有 intelligentUI 网关。

每个工具槽最多三个命令，顺序为主选、第一备选、第二备选。候补来自已实现的同类来源组，并须保留参数签名、已连接的输出字段和类型。点选 TVmaze 剧集后，需要 TVmaze ID 的详情槽只保留原工具。技术社区热帖可以有多个候补。教师可返回空候补，学生使用教师的候补顺序与停止动作训练。教师和学生可选不同的备选顺序。

校准集和留出集均须满足直出覆盖率至少 50%、正确率 Wilson 95% 下限至少 95%。本批未达标，联合模式并行产生两份计划，由同一 DeepSeek 模型另开请求、随机打乱来源进行评审，宿主执行获选计划。它仍然可能误判需求。决策、耗时与理由存在本地 decisions.jsonl。后续训练替换权重后，服务会重新加载学生。手动切换回 Flow 模式可以单独运行教师。

真实读取优先使用原有缓存与导航重试。源读取返回可恢复的 502 时，宿主按顺序切换，重新校验整张图，展示并缓存实际来源。空结果、本机忙碌、鉴权失败和过期请求保留各自状态。备选耗尽后可在详情中手动重读。当前备选顺序属于本次运行，导出的计划记录当时正在使用的工具。

## 复现

在项目根目录运行，Node 22+，Python 需能加载本机量化 ONNX。沿用项目 .env 的 MiniLM 路径与已授权的教师网关。

```powershell
python -m pip install -r benchmarks/student-flow/requirements.txt
node benchmarks/student-flow/run.mjs pilot
node --env-file=.env benchmarks/student-flow/compare.mjs
```

pilot 会续跑到 600 条需求，准备数据、蒸馏候补并训练权重。逐条结果保存在本目录的 local 子目录，不进入网页静态目录。历史教师原文追加保存，dataset.jsonl 汇总每个样本的最新标签。修订提示后可使用以下命令重标语法无效记录并重训。

```powershell
node --env-file=.env benchmarks/student-flow/collect.mjs 600 --repair
node benchmarks/student-flow/run.mjs train
```

在 local/human-review.json 的 120 项中填写 correct 为 true 或 false，依据原句判断工具、字面参数、点选依赖和澄清是否必要。人工通过至少 114 项后才扩量。expand 分批调用教师，到累计至少 6,000 条机器筛选合格样本时结束并重训。未来真实手机数据应先封存盲测集，再从其余数据补训练样本。

```powershell
node benchmarks/student-flow/dataset.mjs --score
node benchmarks/student-flow/run.mjs expand
```

## 浏览器验收

设置 COMPOSER_URL、PLAYWRIGHT_MODULE 和 CHROMIUM_PATH 后运行以下测试。browser.cjs 使用真实 DeepSeek 与 OpenCLI，仅向故障切换场景的第一个来源注入 502。host-cases.cjs 使用可控响应验证重试边界。

```powershell
node benchmarks/student-flow/browser.cjs
node benchmarks/student-flow/host-cases.cjs
```

查看 [本机实测](../../docs/LOCAL-VALIDATION.md) 和 local 中的 comparison.json、metrics.json、browser.json。

## 可执行标准答案的扩量实验

本实验单独使用 local/scale，不覆盖联合规划使用的 student.pt。先生成教师句式，再填入实体、编译答案。9,000 条扩至 18,000 条时锁定原来的测试数据。训练、评估与诊断均可从项目根目录运行。

```powershell
$env:MINILM_MODEL_DIR = (node --env-file=.env -p "process.env.MINILM_MODEL_DIR")
node --env-file=.env benchmarks/student-flow/scale-data.mjs
node --env-file=.env benchmarks/student-flow/scale-recall.mjs
python benchmarks/student-flow/scale-train.py
node --env-file=.env benchmarks/student-flow/scale-challenge.mjs
node --env-file=.env benchmarks/student-flow/scale-data.mjs --extend
node --env-file=.env benchmarks/student-flow/scale-recall.mjs --extend
python benchmarks/student-flow/scale-train.py --extend
python benchmarks/student-flow/scale-diagnose.py 18000
node --env-file=.env benchmarks/student-flow/scale-audit.mjs 18000
node benchmarks/student-flow/scale-report.mjs
```

[学习曲线、盲测与数据下载](../../docs/student-scale/README.md)
