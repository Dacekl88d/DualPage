# DualPage 仓库维护

## 入口保持稳定

GitHub Pages 现有路径：`index.html`、`guide.html`、`playground.html`、`options.html`。Chrome/Edge 通过 `manifest.json` 加载背景服务、弹窗、设置页和网页翻译模块。保留所有 HTML 入口、manifest、背景服务和隐私说明的路径，避免旧链接失效；`.stitch/` 是设计参考，不是扩展运行源。

## 代码按用途维护

- `site/`：官网与演示交互；修改官网不需要改翻译引擎。
- `ui/`：弹窗与设置交互。
- `content/`：网页检测、翻译、渲染、悬浮控件、样式。
- `background.js`：请求转发、翻译引擎、缓存和扩展服务。
- `shared/`：设置模型与默认配置。
- `icons/`：正式品牌图标。 
- `docs/`：项目维护说明与后续测试文档。

`index.html` 与 `guide.html` 当前是相同的入口实现，尚未合并，避免改变浏览器扩展中已有使用说明入口和对外链接。修改二者时核对一致性。

## 本地测试

1. 在仓库根目录运行 `python3 tools/check_layout.py`。
2. Chrome 或 Edge 扩展页启用开发者模式，加载仓库根目录（含 `manifest.json`）。
3. 验证弹窗、设置、网页翻译及恢复原文，重载扩展后再次验证。
4. 验证官网和演示页，中英文/主题切换与原文/双语模式。

路径检查只验证文件引用，不代表在线翻译和浏览器运行已全部验证。

## 发布约束

目前没有自动发布工作流。发布前不要上传整个仓库：ZIP 根目录必须有 `manifest.json`，并包含 `background.js`、`popup.html`、`options.html`、`guide.html`、`index.html`、`playground.html`、`ui/`、`site/`、`content/`、`shared/`、`icons/`。不要打包 `.stitch/`、注释性文档、配置文件、密钥或 Git 元数据。检查压缩包内这些路径。官网与浏览器扩展的发布是两件独立的事；确认测试后再更新 Release 或部署。

## 故障测试

回归用例应记录明确的网页、引擎、复现步骤、预期与实际结果。重点覆盖翻译接口超时、空结果、部分结果、原文返回、滚动加载与恢复原文；不得以收到 HTTP 成功响应代替译文质量验证。
