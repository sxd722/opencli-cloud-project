# Flow v2 的 Mac 对照实验

需要 Node.js 22+。在解压后的项目根目录执行。selftest 使用测试数据和参考程序；本地模型实验通过兼容 OpenAI 的 chat/completions 接口访问 oMLX。

```sh
node benchmarks/mindstorms/run.mjs selftest
export LOCAL_MODEL_BASE=http://127.0.0.1:1234/v1
export LOCAL_MODEL_ID=Qwen3.8-27B-4bit
node benchmarks/mindstorms/run.mjs cards
node benchmarks/mindstorms/run.mjs flow
node benchmarks/mindstorms/run.mjs lambda
node benchmarks/mindstorms/run.mjs table
MIND_CASES=paraphrases.json MIND_OUT=mac-table-paraphrases.json node benchmarks/mindstorms/run.mjs table
```

cards、flow、lambda 三种模式使用相同的 60 条需求、字段契约和四组读取夹具。cards 只披露有限的固定构造器，flow 允许用点号引用当前行，lambda 要求显式写 row => row.field。单看共同能表达的题评价格式优劣，全题得分衡量表达覆盖率。按需求计一次，每题最多两次本机生成。保存原始决策和修复次数，语义错误只有在夹具执行后才可发现；独立模式不会用参考答案指导修复。程序的末步是交付结果。严格评分比较列值、记录顺序、输入默认值与读取参数，等价表达式可通过，参数同义改写或额外输出列可能被判失败。缺参和不支持题另核对决策类型。

夹具包含换选、调整金额、空集合、价格缺失、并列最低、父行读取失败以及超过批量上限的行。测试记录只用于验证计算语义。production 模式需要完整运行的 Composer 服务和已配置的 DeepSeek 网关，经过实际站点召回、模型生成及校验，再以夹具对交付程序评分。真实站点取数由浏览器验证单列。

```sh
COMPOSER_URL=http://127.0.0.1:8086 node benchmarks/mindstorms/run.mjs production
```

table 单独评估端侧模型对表运算槽位的填写，使用与生产路径相同的宿主绑定与编译，不调用 DeepSeek。它直接披露 15 个只读签名，不包含生产路径的召回预分析或自由 Flow 兜底，适合隔离测量弱模型的这一项能力。未达到的题目保留原始决策和编译诊断。

结果保存在 benchmarks/mindstorms/runs。用 MIND_CASES 切换题集，MIND_OUT 指定结果文件名以保留基线。完整服务可在本地环境变量中配置同一 LOCAL_MODEL_BASE 和 LOCAL_MODEL_ID，优先让端侧模型生成。页面普通 Flow、固定模板、联合规划继续使用各自原有路径。
