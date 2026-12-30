# AGENTS.md — Role-Play 项目协作指南

本文件是给 AI 编码助手的**入口说明**。开始改动前先读本文件，再按任务查阅架构与功能文档。

## 项目一句话

Role-Play 是酒馆（SillyTavern）风格的角色扮演聊天应用，**纯前端**：Vue 3 + Vite 5 + TypeScript + Pinia + Vue Router（Hash 路由）+ IndexedDB（原生 API 封装在 `src/utils/db.ts`）。默认 `VITE_BACKEND_ENABLED=false`，无后端、无登录，角色/对话/模型配置/个人称呼保存在浏览器本地。代码保留了后端模式入口（`src/api/`、`src/views/admin/`、登录/评论/同步等），但默认构建下必须可用且不能依赖它们。

## 先读哪些文档

| 文档 | 用途 |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构、启动流程、IndexedDB 结构、聊天数据流、修改指南、技术债 |
| [docs/FEATURES.md](docs/FEATURES.md) | 当前**实际可用功能**、行为细节、设计原因、已知边界（中文） |
| [docs/FEATURES_EN.md](docs/FEATURES_EN.md) | 功能文档英文版，与中文版同步维护 |
| [README.md](README.md) | 精简用户向说明；除非用户明确要求，不要改写它。新功能/细节说明写入 `docs/FEATURES.md`，架构变化写入 `docs/ARCHITECTURE.md` |

## 用户使用习惯与优先场景

- 用户的主要使用场景是**手机**，并以 **PWA（安装到主屏幕/独立窗口）** 的方式使用；桌面浏览器不是唯一验收场景。
- 功能设计、交互与验证应优先保证手机竖屏和 PWA 独立窗口的体验：触控目标、软键盘/安全区/视口、移动端滚动与宽度、离线缓存与更新提示、手机上的文件导入流程等。
- 涉及界面/交互的改动不要只在桌面宽度下确认；在最终说明中写明手机/PWA 下是否验证、未验证的部分是什么。

## 常用命令与验证基线

环境：Node.js 22 + npm。

```bash
npm ci              # 安装依赖（node_modules 已存在时通常无需重装）
npm run dev         # 开发服务器 http://localhost:3000/#/chat
npm run build       # 生产构建到 dist/（当前唯一稳定的硬性验证门槛，必须通过）
npm run preview     # 预览构建，通常 http://localhost:4173/role-play/#/chat
npm run typecheck   # vue-tsc --noEmit；见下方“类型检查现状”
```

- **类型检查现状**：`npm run typecheck` 目前有约 373 个历史类型错误（截至 2026-12-30 复查），集中在 `src/stores/chat.ts`、`src/api/index.ts`、`src/views/admin/*` 等，`npm run build` 并不运行 vue-tsc。不要声称 typecheck 通过；改完代码应对比该基线，确认**没有新增**类型错误。不要顺手大规模修复无关历史类型错误。
- 项目**没有**单元测试脚本。改动后至少运行 `npm run build`，并对涉及的界面行为做手动/浏览器验证（或明确说明未验证的部分）。
- 开发模式不注册 Service Worker；PWA / 离线缓存只在 `npm run build` 的生产产物中生效。

## 代码地图

```
src/
  main.ts                  应用入口：装载、主题、视口/键盘适配、旧数据迁移、SW 注册
  App.vue                  根组件（router-view + 全局通知/弹窗容器）
  router/index.ts          Hash 路由：/chat、/friends、/admin/*；含后端/管理员守卫
  views/chat/ChatView.vue  聊天页总入口：角色、会话、模型、搜索、背景、状态、初始化
  views/chat/components/   聊天子组件：ChatSidebar、ChatMessages、ChatMessage、ChatInput、
                           ModelPickerChip、ChatSessionModal、ChatSearchModal、
                           CustomModelConfigModal、UserDataSettingsModal、BackgroundSelectorModal 等
  stores/chat.ts           核心聊天 store：角色/会话/消息、后台流、未读、模型绑定、快捷切换、导入导出
  stores/sessionSuggestions.ts  按会话隔离的“建议回复”后台任务
  stores/modelConfig.ts    自定义模型配置列表（IndexedDB: model_configs）
  stores/userData.ts       全局预设/世界书/正则脚本（key: role_play_user_data）
  stores/user.ts           用户/本地角色列表/内置角色初始化；默认模式下 user 为 null
  stores/chat.ts 等        themeStore/settingsStore/admin 等部分 store 为旧后端遗留或未在主流程使用
  composables/useCustomModel.ts  自定义模型配置与当前会话的同步逻辑
  composables/useCharacter.ts    角色增删改、导入、与聊天页协作
  utils/db.ts              IndexedDB 封装与 key 约定、会话索引/消息读写、旧数据迁移
  utils/localFriendStorage.ts    本地角色卡文件（JSON/PNG blob）、头像、排序 meta
  utils/characterImport.ts       角色卡解析、PNG 文本块读写、标准化
  utils/defaultCharacters.ts    内置角色首次安装/更新（与 bundledCharacters.ts 配合）
  bundledCharacters.ts     内置角色清单（id、json、image、since、revision 等）
  utils/contextBuilder.ts  组装发往模型的上下文（预设、世界书、角色、历史、用户消息）
  utils/llmClient.ts       OpenAI 兼容 / Anthropic 流式请求、模型列表、地址规范化
  utils/messageRenderer.ts 消息渲染：Markdown、DOMPurify、CoT、正则、HTML iframe 卡片
  utils/regexUtils.ts / streamingRegexProcessor.ts  正则编译与流式节流处理
  utils/chatSearch.ts      跨角色对话搜索（读取 db 只读遍历）
  utils/theme.ts / backgroundService.ts  主题、聊天背景
  offline.ts               离线状态与 Service Worker 更新（注册入口在 main.ts）
  locales/{types,zh-CN,en-US}.ts  i18n 文案（新增文案三处都要改）
  api/index.ts             后端 API 封装（默认纯前端模式被 backendMode 守卫拦截）
  components/              通用组件：CharacterForm、WorldInfoEditor、RegexEditor、PresetEditor 等
  views/admin/             管理后台（仅启用后端且配置 SHOW_AUTH_ENTRY 时可达）
  views/friends/           旧“角色列表”页（主要依赖后端 API）
vite.config.ts             base、PWA、开发代理、内置角色移动头像生成
.github/workflows/static.yml  push master 自动构建并部署 GitHub Pages
```

## 核心数据模型与不变量

- **角色（Character）**：卡片数据 `data`（name/description/first_mes/character_book/regex_scripts…）+ `role_play` 元数据（id、shared 等）。原始卡片文件以 JSON/PNG blob 保存在 IndexedDB `characters` store；列表元数据与排序在 `local_friends_list` / `friend_meta`。内置角色由 `bundledCharacters.ts` + `defaultCharacters.ts` 管理（首次安装一次、按 `since`/`revision` 更新，不覆盖用户改过的卡、不重新添加用户删除的角色）。
- **多会话**：每个角色下有多个对话。会话索引键 `silly_tavern_chat_index_<characterId>`（`ChatSessionMeta[]`，含 id/title/createdAt/updatedAt/messageCount/preview/modelBinding）；消息键 `silly_tavern_chat_session_<sessionId>`；每个角色当前会话 ID 存 localStorage `role_play_active_chat_<characterId>`。旧版单记录键 `silly_tavern_chat_<characterId>` 在首次访问时懒迁移。所有会话索引/消息的读改写用 `chatTransaction` 事务，禁止绕过 `db.ts` 直接散写 IndexedDB。
- **每会话模型绑定**：`ChatModelBinding = { useCustomModel, selectedModel?, customConfigId?, customModel? }`，**不存 API Key**（只引用 `modelConfigStore` 的配置 ID）。切换会话时先 `persistSessionModelBinding()` 保存当前，再 `applySessionModelBinding()` 应用目标；老会话无绑定时继承当前设置并固化。发起生成时用 `captureTarget()` 快照会话/模型/凭据，避免切换导致串话。
- **后台回复**：`backgroundStreams` 用 `sessionKey(characterId, sessionId) = JSON.stringify([characterId, sessionId])` 为键，生成始终写回发起时的会话；完成的非当前会话标记未读（`unread`，localStorage `role_play_unread_sessions`）；`isStreaming` 只反映当前会话。删除/复制/清空正在生成的会话需被阻止。
- **快捷切换**：`recentConversations`（最多 6 条，localStorage `role_play_recent_conversations`）记录最近访问的会话；`quickSwitchTarget` 依次回退到当前角色其它会话、其它角色上次会话。`ChatView` 负责按钮与开关（`role_play_show_quick_switch_button`、`role_play_auto_switch_after_send`）。
- **建议回复**：`useSessionSuggestions` 按 sessionKey 隔离状态，只有正常完成回复才刷新；同上下文快照复用；切换/取消 abort 过期请求。
- **模型配置**：配置列表存 IndexedDB `model_configs`；激活配置 ID 存 localStorage `active_model_config_id`。新配置默认全空（无预置 URL/Key/模型）；API Key 只在本机。`useCustomModel` 负责配置 CRUD、模型列表、与 `chatStore.customModelConfig` 同步；**不要用配置默认值无条件覆盖当前对话已选模型**（历史上形成过自锁）。
- **存储**：IndexedDB 数据库 `SillyTavernDB`，`DB_VERSION = 4`，object stores：`store`（KV：模型配置、用户数据、背景设置、会话索引/消息等）、`files`（blob：背景图等）、`characters`（角色原始文件 blob）、`chats`/`backups`（旧记录结构，主流程基本未用）。localStorage 保存主题/语言/侧栏/称呼/最近角色/未读/滚动位置/配置激活 ID 等 UI 与轻量状态；详细键见 `docs/ARCHITECTURE.md`。
- **上下文组装**：`sendMessage`/`regenerateFrom` → `buildLocalContext` → `buildContext({ character, history, userMessage, userName, userWorldInfo, userPresets, userRegexScripts })`。当前实现把所有**启用**世界书条目按位置/顺序/深度插入（**关键词/概率等触发筛选尚未接入**）；正则脚本只在消息渲染层生效，不改 Prompt；没有本地 Token/历史截断。
- **渲染**：`renderMessage` 处理 `<think>`/`<cot>`、`{{user}}`、正则（流式 1s 节流、结束后完整重算）、`marked` + `DOMPurify`；完整 HTML / HTML 代码块渲染为带高度自适应的 sandbox iframe。
- **纯前端模式守卫**：`src/utils/backendMode.ts` 的 `installBackendRequestGuard()` 在 `config.backendEnabled === false` 时拦截同源 `/api` fetch。默认模式不要新增依赖后端的调用；若必须调用，先判断 `config.backendEnabled`。

## 修改时的约定与陷阱

- **不要提交凭据**：API Key 不写进源码/默认配置/文档；`docs/GIT_PUSH_AUTH.md` 是本机凭据说明，已加入 `.gitignore`，不要提交，也不要在回复里泄露凭据。
- **i18n**：新增界面文案时同时更新 `src/locales/types.ts`、`zh-CN.ts`、`en-US.ts`；新代码用 `useI18n()` 的 `t()`。仓库仍有部分旧组件直接写中文，不要盲目大规模替换。
- **样式**：使用主题 CSS 变量（`var(--theme-*)`）与 Tailwind；不要写死会破坏亮/暗主题的颜色。
- **大文件**：`src/views/chat/ChatView.vue`（约 2000 行）、`src/stores/chat.ts`（约 1770 行）、`src/utils/localFriendStorage.ts`（约 1400 行）很大。改动前先定位相关段落与 store 方法，避免重复定义状态/函数；小改动不要顺手重构（用户未要求不拆大文件）。
- **角色卡与内置角色**：改内置卡 JSON 会改变内容指纹/更新判断，需理解 `defaultCharacters.ts` 与 `bundledCharacters.ts` 的 `since`/`revision`/`legacyHashes`/`legacyRepairs` 逻辑；不要随意改内置角色清单或覆盖用户修改。
- **删除角色**：本地删除走 `removeLocalFriend`，目前不会清理该角色的会话索引/消息（旧 UI 提示文案仍称会一并删除）；处理相关需求时注意此数据一致性现状。
- **已存在但未接入/受限的能力**（不要按“以为存在”去用）：世界书触发筛选、正则 `promptOnly` 对 Prompt 的作用、`minDepth/maxDepth`、整站一键备份 UI（`dataTransferService` 未被界面调用）、历史长度截断、tokenCounter 的截断函数。UI locale 文案中存在旧后端/未启用功能的 key，**不要仅凭 locale 或组件存在就断定功能可达**。模型可用性验证已接入界面（`useModelValidation` + `llmClient.verifyModel`）。
- **测试/构建**：不存在测试脚本；`npm run build` 是硬门槛，改动后必须跑。界面/移动端键盘/PWA 改动需要说明实际验证方式。

## 子任务与并行协作

- 本项目**允许给 AI 开子任务/子代理**来并行推进工作（用户已明确授权）。适合拆分的场景：独立模块调研、文档撰写/翻译、代码检索、构建与部署核对、独立验证/反例检查等。
- 拆分原则：每个子任务目标单一、范围清晰；在任务说明中提醒子代理先读本文件和对应文档，并限定可读/可改的文件范围。避免多个子任务同时修改同一文件；**Git 暂存、提交、推送由主代理统一执行**，不要让子任务直接提交或推送。
- 集成要求：子任务的产出视为草稿/建议，主代理必须复核 diff、解决冲突、更新文档并运行验证（至少 `npm run build`），再按交付约定提交推送。不要盲目采信子任务结论。
- 小型或强耦合改动（例如大文件内连续修改、跨 store 的状态变更）不必强行拆分，优先保证正确性。

## 文档更新要求

- 新增/改变**用户功能或行为**：同步更新 `docs/FEATURES.md` 和 `docs/FEATURES_EN.md`（功能、限制、变更原因）；保持两份一致。
- 改变**架构、数据流、存储结构、核心约束**：更新 `docs/ARCHITECTURE.md` 和本文件相关部分。
- 不要主动改写 `README.md`；除非用户明确要求更新它。
- 不要提交个人/临时笔记（如 `docs/GIT_PUSH_AUTH.md`）；根目录/文档目录的临时产物不要入库。

## 交付约定（必须遵守）

除非用户另有要求，完成修改并通过验证后：

1. 先 `git status --short` 检查改动，只暂存本次相关文件；不要夹带无关文件、未跟踪的本地笔记或凭据。
2. 更新对应文档（见上节）并运行 `npm run build`（必要时做手动验证与类型检查基线对比）。
3. 直接提交本次相关改动并推送到当前分支的远端（正常 `git push`，**不要强制推送**）；提交信息说明改动目的。
4. 核对远端提交与部署结果：
   - `git ls-remote origin refs/heads/<当前分支>` 与本机 `git rev-parse HEAD` 一致；
   - 若推送到 `master`，等待 GitHub Actions Pages workflow 完成且 `conclusion == success`（可查询 `https://api.github.com/repos/lifebaii/role-play/actions/runs?branch=master&per_page=1`；本机可能没有 `gh`）；
   - 必要时确认演示站返回 HTTP 200。
5. 最终回复用中文，说明改了什么、验证结果、提交号/部署结论，以及任何未验证或有影响的事项。

## 仓库卫生

- 不把抓取页面（`*.html` 搜索结果）、候选图片目录、临时 URL 清单、空文件、工具工作区放进仓库或留在根目录；本地试验产物请放仓库外或加入 `.gitignore`。删除未跟踪文件前先确认是否被代码引用、是否在 Git 历史中、以及是否会被 `public/` 构建复制到 `dist/`；不确定的用户数据先归档到仓库外。
