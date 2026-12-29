<p align="center">
  <img src="icons/logo256.png" width="88" height="88" alt="DualPage Logo" />
</p>

<h1 align="center">DualPage</h1>

<p align="center">
  <strong>双面阅读，如原生般自然。</strong><br/>
  轻量、零服务器隐私、极简风格的全网页与视频实时双语翻译浏览器扩展
</p>

<p align="center">
  <a href="https://github.com/Dacekl88d/DualPage/releases/latest/download/DualPage-latest.zip">
    <img src="https://img.shields.io/badge/一键下载最新安装包-v3.2.0%20ZIP-0071E3?style=for-the-badge&logo=github" alt="一键下载 DualPage 最新安装包" />
  </a>
  <a href="https://github.com/Dacekl88d/DualPage/releases/latest">
    <img src="https://img.shields.io/badge/查看历史版本-Releases-1D1D1F?style=for-the-badge" alt="查看 Releases" />
  </a>
</p>

---

## 核心卖点

- **真正零服务器（Zero-Server Privacy）**：无账号、无后端、无追踪、无会员锁；你的 API Key 与自定义术语表仅保存在本机浏览器中。
- **首屏极速秒翻**：首屏 12 条可见文本优先极速出字 + 5 路并发大包 + 5000 条跨天本地缓存（0% GPU 占用），常逛网站切页 0ms 秒出中文。
- **整段无感双语对照**：按完整语义段落翻译，无色块、无竖线，融入网页原本排版，按钮与导航栏不撑破布局。
- **全免费视频实时双语字幕（YouTube / 全网 HTML5 `<video>`）**：开启视频 CC 字幕即自动叠加极简毛玻璃中英双语字幕，支持全屏与「双语 / 仅译文」切换，0 延迟、0 显卡占用。
- **划词沉浸式对照**：选中任意外语片段弹出双按钮毛玻璃条——`划词翻译`（弹窗支持复制与朗读）或 `沉浸对照`（直接在该段下方插入双语译文）。
- **Apple 风格液态玻璃悬浮胶囊**：无边框矢量 Logo，翻译中有流光、完成时轻弹，支持全屏拖动、左右弹性贴边、跨页记住位置，点 `⋯` 可切换显示模式、自动翻译本站或重新扫描本页。
- **深度适配 x.com**：推文、引用推、简介和长文按原段落换行对照翻译，点「显示更多」展开后自动重译，滚动加载与虚拟列表回收也不漏翻；严格 CSP / Trusted Types 下同样可用。
- **多引擎 + 开放任意自定义 API**：
  - **免 Key 开箱即用**：Google 网页（默认极速）、浏览器原生本地离线翻译（Chrome/Edge 内置 AI）、Pollinations 开源 AI（含文字与视觉识图），支持三级自动切换兜底。
  - **自带 Key / 自定义 API**：独立极简配置页，多平台 Key 独立保存，支持智谱 GLM（自动复用免费视觉模型 `glm-4v-flash`）、硅基流动（自动调用免费视觉模型 `Qwen2.5-VL`）、DeepSeek、Google Gemini 及任意 OpenAI 兼容接口 / 本地 Ollama。
- **可视化专属术语表（支持 Excel 模板）**：支持在配置页逐条增删，一键下载 UTF-8 CSV 模板用 Excel/WPS 编辑后导入，或一键导出/导入整套配置 JSON 分享给团队。

---

## 一键下载 & 30 秒安装（Chrome / Edge）

1. **[👉 点此一键下载最新版压缩包 (`DualPage-latest.zip`)](https://github.com/Dacekl88d/DualPage/releases/latest/download/DualPage-latest.zip)** 并解压到本地任意文件夹。
2. 在浏览器地址栏打开 `chrome://extensions/` 或 `edge://extensions/`。
3. 打开右上角 **「开发者模式」** 开关（浏览器自带功能，完全免费）。
4. 点击左上角 **「加载已解压的扩展程序」**，选择刚刚解压出的文件夹即可立即使用。

---

## 快捷键

- `Alt + T`：一键开关当前网页实时翻译 / 还原原文
- `Esc`：关闭划词卡片或快捷菜单

---

## 隐私说明

详见 [PRIVACY.md](./PRIVACY.md)。

## 项目目录

- `index.html`、`guide.html`、`playground.html`：官网与在线演示，现有 URL 保持不变。
- `site/`：官网和演示页的交互脚本。
- `manifest.json`、`background.js`：浏览器扩展入口及后台服务。
- `popup.html`、`options.html`、`ui/`：扩展弹窗、配置页及其样式和脚本。
- `content/`：网页内容注入、翻译逻辑、浮动控件和样式。
- `shared/`、`icons/`：共享配置与品牌资源。
- `.stitch/`、`DESIGN.md`：现有设计资料；`PRIVACY.md` 保留正式隐私说明入口。
- `docs/`、`tools/`：维护说明与文件路径自检。

开发、打包和发布前运行：

```bash
python3 tools/check_layout.py
```

详见 [项目维护与打包说明](docs/maintainer.md)。
