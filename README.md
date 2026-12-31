# Role-Play

中文 | [English](docs/README_EN.md)

<img src="public/pwa-192x192.png" alt="Role-Play Logo" width="100" />

一个类似酒馆（SillyTavern）的角色扮演聊天**纯前端**项目：基于 Vue 3 + Vite + TypeScript，无需后端、无需登录，角色、聊天记录与模型配置全部保存在浏览器本地。

在线演示：**https://lifebaii.github.io/role-play/**

## 功能

- 角色创建、导入（JSON / PNG 角色卡）、导出与编辑；首次访问自动导入两个内置角色
- 自定义模型流式对话，支持 OpenAI 兼容与 Anthropic 协议；可多套配置、自动获取或手填模型名
- 世界书、正则脚本、预设、角色背景
- 聊天记录 JSONL 导入/导出、TXT 导出；预设/世界书/正则脚本 JSON 导入导出；角色卡 PNG/JSON 导出
- 亮色/暗色主题、响应式布局、PWA，中英双语

## 快速开始

环境要求：Node.js 22 + npm

```bash
npm ci          # 安装依赖
npm run dev     # 开发，访问 http://localhost:3000/#/chat
npm run build   # 构建，产物在 dist/
npm run preview # 预览
```

局域网访问用 `http://服务器IP:3000/#/chat`；构建后预览地址为 `http://localhost:4173/role-play/#/chat`。

## 使用

1. 首次进入填写“剧本中怎么称呼你”并保存。
2. 在模型配置中填入自己的 API 地址和 Key。新配置默认全部为空（不预置任何服务），API Key 留空由每位用户自行填写；配置窗口支持三至四行快速粘贴：`配置名 / API 地址 / API Key / [模型名]`，省略模型名时会自动获取，失败可手填。
3. 从左侧角色列表选择角色开始聊天。

切换提供商不会覆盖已填写的 API 地址。

## 数据说明

- 数据按“协议 + 主机 + 端口 + 浏览器配置文件”隔离，不同设备/浏览器之间不共享。
- API Key 只保存在当前浏览器、不会上传；清除网站数据会删除全部本地数据，请定期用导出功能备份。
- 纯前端无法安全共享 API Key 或强制服务端配额；确有需要时应增加后端代理。
- 后端默认关闭（`.env` 中 `VITE_BACKEND_ENABLED=false`）；登录、签到、在线角色、聊天同步等功能需启用后端后可用。

## 部署

推送到 `master` 后，`.github/workflows/static.yml` 使用 Node.js 22 自动构建并部署到 GitHub Pages（Vite `base` 为 `/role-play/`）。

## 技术栈

Vue 3 · TypeScript · Vite 5 · Tailwind CSS · Pinia · Vue Router（Hash） · IndexedDB（原生封装） · vite-plugin-pwa · marked + DOMPurify

## 许可证

[MIT](LICENSE)
