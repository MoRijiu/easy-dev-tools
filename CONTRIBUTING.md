# 贡献指南

欢迎为极速开发工具箱提交改进：修 Bug、打磨现有工具，或新增工具。本文说明本地开发方式与本项目的几条硬口径，细节以 `docs/` 下文档为准。

## 环境与本地运行

- Node.js `^18.0.0 || >=20.0.0`（与 `package.json` 的 `engines` 一致，仓库根 `.nvmrc` 推荐 20），npm `>= 7.0.0`。
- 安装与运行：

```bash
npm install     # 安装依赖
npm run dev     # 本地开发（Vite 开发服务器）
npm run build   # 构建生产产物到 dist/
npm run preview # 预览构建产物
```

- 构建环境变量只有一个 `VITE_APP_ENV`（取值 `prod` / `test` / `dev`，决定版本徽标后缀），可复制根目录 `.env.example` 为 `.env` 后修改；真实 `.env` 文件已被 `.gitignore` 忽略，不要提交。

## 项目口径（提交前请先对齐）

- **纯前端、本地运行**：全部工具在浏览器本地运行，数据不上传服务器；新功能不引入后端服务或网络请求。
- **依赖保持精简**：运行时依赖只有 `vue`、`vue-router`、`qrcode`、`jsqr` 四个；新增依赖须在 PR 里说明必要性，优先用浏览器原生能力实现。
- **设计与交互规范**：见 `docs/DESIGN.md`（紧凑布局、中性色走 CSS 变量不写死、状态消息可播报等）；需求背景见 `docs/REQUIREMENTS.md`。

## 新增工具

1. 在 `src/router/tools-config.js` 注册工具——该文件是工具名称、分组、路径、别名与 SEO 元数据的唯一数据源，首页、搜索与命令面板都读它。
2. 核心逻辑写成纯函数放 `src/utils/`，页面组件放 `src/views/tools/` 对应分组目录下，并保持按路由懒加载。
3. 同步刷新与配置对应的静态文件（如 `public/sitemap.xml`、`public/llms.txt`），不要改出与配置不一致的内容。

## 代码风格

- 遵循根目录 `.editorconfig`：UTF-8、LF 行尾、2 空格缩进、文件末尾留空行、裁剪行尾空格（Markdown 除外）。
- 提交前确保 `npm run build` 构建通过。

## 提交与 Pull Request

- 从 `main` 切功能分支开发，通过 Pull Request 合入 `main`；PR 描述写清改动内容与验证方式（构建结果、涉及工具的手测结论）。
- 一个 PR 只做一件事；涉及视觉改动时附桌面与移动端截图便于对照。

## 安全问题

发现安全问题请**不要**公开提交 Issue 或 PR，按 `SECURITY.md` 的方式私下报告。

## 许可证

本项目以 MIT 许可证发布，提交贡献即表示同意以 MIT 许可证授权你的贡献。
