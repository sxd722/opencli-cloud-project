# Gemini 原稿与真实数据宿主

[打开逐格对照](index.html)可选择风格、语义和宿主入口。点击任意截图查看原尺寸。[Gemini 总览](reference.jpg) · [宿主总览](host.jpg)

| 语义 | 本轮真实数据 | 视觉验收点 |
|---|---|---|
| S1 指标走势 | npm 搜索和一周下载量 | 主指标、时间序列与上下游摘要。蒸汽波是磁带和仪表，极光是磁轨和发光点阵 |
| S2 行程票卡 | 12306 北京南至天津的列车及票价 | 两端车站、发到时刻和票价。各风格分别使用票证、公路、地铁切片、极地航迹、水渠 |
| S3 双实体对比 | 东方财富 NVDA 与 GOOG | 两侧各自展示代码、报价及涨跌幅，能区分同源不同记录 |
| S4 主从阅读 | arXiv 机器人方向论文及详情 | 左边选论文，右边读摘要。四种材质为 CRT、档案袋、深色透镜和羊皮纸 |
| S5 并列看板 | npm 与 crates 检索 qrcode | 两个独立仓库的结果可分别检查。原稿四款强风格的 S5 与 S1 共用主舞台 |
| S6 媒体浏览 | B 站搜索「雨夜散步」和视频详情 | 所选视频的真实封面、可切换的数据源标签和记录选择器 |

### 宿主适配

00 在原有融合组件上实现票根、双实体中轴、主从栏和媒体抽屉，沿用 480px 自适应卡面和系统深浅色。01–04 接入附件的分场景模板、图案与 Canvas 绘制，桌面卡宽上限为 580px。字体使用本机回退，CLI 来源及重试入口保留在卡片下方。原稿展示的是预设数据，本宿主按运行态填充，价格、时刻、封面、记录数和文字长度会随查询结果变化。

四款风格切换各有转场，减少动态效果偏好开启时直接切换。原稿在部分转场中，动画首帧时间早于点击时刻，Canvas 会收到负半径。宿主将首帧进度下限设为零，转场结束后移除画布。原稿截图取静态卡面，截取时隐藏转场遮罩并重绘材质。[原稿异常记录](reference-errors.json)

### 验证与复跑

浏览器脚本对六份计划分别遍历五种风格。它检查自动路由、浏览器脚本异常、展开、键盘打开来源详情、媒体标签切换及只切视图时的 CLI 请求数。另在 390px 视口检查深色阅读展开态，点选第二条 B 站记录后核对详情 ID 与实际解码图片 URL。两个宿主入口均通过这一流程。真实数据可以由已有 CLI 缓存命中。

[模块页检查结果](host-checks.json) · [独立 HTML 检查结果](standalone-checks.json) · [手机阅读展开截图](host/mobile-dark-reader.png)

在仓库根目录运行以下命令。Playwright 和 Chromium 可以通过环境变量指向本机安装位置。捕获 Gemini 原稿时需要提供原始附件，且原稿自身会从外部加载样式相关依赖。

```powershell
npm test
npm run build:standalone
$env:PLAYWRIGHT_MODULE = "$env:USERPROFILE/Workspace/intelligentUI/node_modules/playwright-core"
$env:CHROMIUM_PATH = "$env:LOCALAPPDATA/ms-playwright/chromium-1208/chrome-win64/chrome.exe"
node scripts/verify-multiverse.cjs "原始附件路径"
$env:COMPOSER_URL = "http://127.0.0.1:8083/"
node scripts/verify-multiverse.cjs
$env:COMPOSER_URL = "http://127.0.0.1:8083/OpenCLI-Atomic-Composer.html"
node scripts/verify-multiverse.cjs
```
