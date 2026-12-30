# Role-Play 架构与开发指南

面向开发者和 AI 助手的架构说明。用户功能、行为细节和设计原因见 [FEATURES.md](FEATURES.md)；AI 协作约定见 [../AGENTS.md](../AGENTS.md)。

## 1. 总览

- **形态**：纯前端单页应用；Vue 3 `<script setup>` + TypeScript + Pinia + Vue Router（Hash）+ Tailwind CSS；Vite 5 构建，`vite-plugin-pwa`（Workbox）提供生产环境离线能力。
- **默认模式**：`.env`/`.env.example` 默认 `VITE_BACKEND_ENABLED=false`。此时 `src/utils/config.ts` 的 `config.backendEnabled=false`，`config.showAuthEntry=false`；`src/utils/backendMode.ts` 会在 `main.ts` 启动时包装 `window.fetch`，直接拒绝同源 `/api` 请求。所有核心功能（角色、会话、模型、预设/世界书/正则、背景、搜索、导出）都在浏览器本地完成。
- **后端模式（遗留）**：`src/api/index.ts`、`src/views/admin/*`、`src/views/friends/*`、`stores/admin.ts`、`stores/user.ts` 的登录部分等为旧配套后端保留。`VITE_SHOW_AUTH_ENTRY=true` 时才显示登录/管理入口。默认构建下不要假设这些功能可用，也不要让核心聊天流程依赖它们。
- **数据位置**：IndexedDB `SillyTavernDB`（v4）+ localStorage（UI 偏好与轻量状态）。没有云端同步；换浏览器/清站点数据即丢失。

## 2. 启动与路由

`src/main.ts` 的执行顺序：

1. `installBackendRequestGuard()`：纯前端模式拦截 `/api` fetch。
2. 设置视口/移动端输入法适配：`visualViewport`、`--app-height`、`--vh`、`--viewport-top`、`virtualKeyboard` 覆盖模式，以及安卓/MIUI 桌面 PWA 的兜底预留与收起逻辑（`checkChatKeyboard` 等）。
3. `loadTheme()`：主题（默认跟随系统）应用到 CSS 变量。
4. `migrateFromLocalStorage()`：把旧版 localStorage 中的用户数据/模型配置等迁移到 IndexedDB（只执行一次，标记 `_storage_migrated_v4`）。
5. 创建 Vue app，安装 Pinia、Router、i18n，挂载 `#app`，移除加载动画。
6. 仅生产构建：`prepareOffline()` 注册 Service Worker（`src/offline.ts`），并监听 `online` 事件重试。

路由（`src/router/index.ts`，`createWebHashHistory`）：

- `/`、`/login` → 重定向 `/chat`。
- `/chat`：`ChatView.vue`，主界面，懒加载。
- `/friends`：旧“角色列表”，主要依赖后端 API。
- `/admin/*`：管理后台；仅当 `config.showAuthEntry` 为真且 `adminStore` 鉴权通过时可进入，否则重定向 `/chat` 或 `/admin/login`。
- 启动 URL `?token=` 登录参数只在后端模式处理。

`ChatView.vue` 的 `onMounted`（简化）：

1. 兜底恢复上次角色：读 localStorage `role_play_last_character_id`，从 `getLocalFriend(id)` 取本地角色（不等角色全量加载）；同时加载自定义模型配置、用户数据（`userDataStore.load()`）。
2. 若上次角色是内置角色尚未在本地，则等待首次角色列表加载。
3. 有角色则 `chatStore.selectCharacter(lastChar)`，否则展开侧边栏。
4. `void userStore.loadDefaults()` **后台**安装/更新内置角色（失败标记 `defaultsFailed`，侧边栏显示重试；不阻塞进入聊天）。
5. 加载聊天背景与当前角色头像。
6. 纯前端模式直接 `chatStore.setUseCustomModel(true)`；后端模式才 `loadModels()`。

## 3. 目录与模块职责

### 3.1 视图层

- `src/views/chat/ChatView.vue`：聊天页容器与总调度。维护：侧边栏开关（桌面持久化 `sidebarOpen`）、三点菜单、头像/背景、错误 toast（点击复制、10 秒自动消失）、改名弹窗、会话管理弹窗、搜索弹窗、背景弹窗、模型配置弹窗、角色编辑弹窗、统计弹窗、关于弹窗；组合 `useCharacter`、`useCustomModel`、`chatStore`。同时监听 `friend-data-updated` 等事件刷新当前角色。
- `src/views/chat/components/`：
  - `ChatSidebar.vue`：角色列表（拖拽排序、删除、进入编辑、导入文件/粘贴 JSON、未读/回复中标记）、当前角色的会话列表、离线状态/更新入口、主题切换、语言切换、底部个人信息/设置入口；PWA 独立窗口的“在浏览器中导入”。
  - `ChatMessages.vue`：消息滚动容器；分页加载更多、贴底折叠、滚动位置保存/恢复、顶部/底部悬浮按钮、建议回复面板、搜索命中定位高亮（`scrollToMessage`）。
  - `ChatMessage.vue`：单条消息气泡、思考过程折叠、操作按钮（重新生成/复制/编辑/删除/分支）、编辑态。
  - `ChatInput.vue`：输入框、模型胶囊（`ModelPickerChip`，透传当前会话生效的模型配置）、建议按钮、快捷切换按钮、发送/继续/停止按钮。
  - `ChatSessionModal.vue`：会话管理（新建/复制/重命名/删除/切换/清空全部、显示绑定模型）。
  - `ChatSearchModal.vue`：跨角色搜索页，直接跟踪 `visualViewport`（120ms 轮询 + 事件）。
  - `CustomModelConfigModal.vue`：模型配置表单/列表/快速粘贴/模型获取/「验证模型」（使用当前表单草稿）。
  - `ModelValidationStatus.vue`：验证结果展示组件（成功耗时；失败内联原因、点击/回车/空格复制错误，2 秒复制反馈），弹窗与模型胶囊共用。
  - `UserDataSettingsModal.vue`：全局预设/世界书/正则脚本页签与 JSON 导入导出（底部三合一）；内含旧同步按钮（后端模式遗留）。
  - `BackgroundSelectorModal.vue`、`UserSettingsModal.vue`、`CharacterModal.vue`、`ChatSyncModal.vue`、`UserDataSyncModal.vue`（后两个主要后端模式）。
- `src/components/` 通用组件：`CharacterForm.vue`（角色表单，嵌套 `WorldInfoEditor`/`RegexEditor`/`ExportFormatModal`/`CharacterImageEditor`）、`PresetEditor.vue`、`CharacterList.vue`、`SearchableSelect.vue`、`Dialog` 等。
- `src/views/admin/`、`src/views/friends/`：旧后端管理/列表页面，默认构建不可达或不可用。

### 3.2 状态层（Pinia，`src/stores/`）

- `chat.ts`（核心，约 1770 行）：
  - 状态：`currentCharacter`、`messages`、`sessions`、`currentSessionId`、`recentConversations`、`isQuickSwitching`、分页状态（`PAGE_SIZE=10`，`displayedMessages`/`displayOffset`/`hasMoreMessages`）、`useCustomModel`、`selectedModel`、`customModelConfig`、`customConfigId`、`backgroundStreams`、`unread`、建议状态（来自 `sessionSuggestions`）、滚动位置。
  - 会话操作：`selectCharacter`、`switchChatSession`、`switchToConversation`、`switchToQuickConversation`、`createNewChatSession`、`duplicateChatSessionById`、`branchChatSessionFromMessage`、`renameChatSessionById`、`deleteChatSessionById`、`clearAllHistoryOfCharacter`、`clearHistory`。
  - 消息操作：`sendMessage`、`regenerateFrom`、`abortStream`、`editMessage`、`deleteMessage`、`loadMoreMessages`、`resetPagination`。
  - 存储/导出：`exportChat`（JSONL）、`exportChatAsText`（TXT）、`importChat`、`clearCharacterHistory`。
  - 模型绑定：`getSessionModelBinding`、`persistSessionModelBinding`、`applySessionModelBinding`、`setSelectedModel`、`setUseCustomModel`、`setCustomModelConfig`、`setCustomConfigId`、`captureTarget`。
  - 上下文与请求：`buildLocalContext`、`executeStream`、`generateSuggestions`；`isCharacterStreaming`、`isConversationStreaming`、`isConversationUnread` 等供 UI 查询。
- `sessionSuggestions.ts`：`useSessionSuggestions(currentKey)` 按 sessionKey 管理建议回复状态/AbortController；`generate(target, history, contextFor, force)`；`sessionKey(characterId, sessionId)` 统一格式。
- `modelConfig.ts`：自定义模型配置列表（IndexedDB `model_configs`）；`addConfig/updateConfig/removeConfig/setDefault/setActive/refreshModelList/duplicateConfig`；旧版未使用的默认预置会在加载时清理字段但保留配置 ID。
- `userData.ts`：全局 `role_play_user_data`（`presets`/`worldInfo`/`regexScripts`），提供启用的 computed、CRUD、JSON 导入导出（存储层）。
- `composables/useModelValidation.ts`：管理单处「验证模型」的临时状态（`idle/testing/success/error`）、AbortController 与运行序号；再次验证、配置变更/重置或组件销毁时中止旧请求，过期结果不会覆盖新状态。核心验证请求在 `utils/llmClient.ts` 的 `verifyModel`。
- `user.ts`：后端用户态（默认模式下 `user=null`，`isAnonymous=true`）；本地角色列表 `friendCharacters`（`getLocalFriends` + `sortFriendsByMeta`）、`loadDefaults()`（`initializeDefaultCharacters`）、`updateUserName`（本地称呼写入 `role_play_local_user_name`）、角色增删包装。`initialFriends` Promise 复用于聊天页等待角色列表就绪。
- 其他 store（`themeStore`、`settingsStore`、`quickReplyStore`、`authorsNoteStore`、`contextTemplateStore`、`instructStore`、`groupChatStore`、`spriteStore`、`admin`）多为旧功能/后端遗留或部分未在默认聊天 UI 使用；改默认功能前先 grep 实际引用。

### 3.3 工具层（`src/utils/`）

- `db.ts`：IndexedDB 封装。`open` 数据库 `SillyTavernDB`（`DB_VERSION=4`），object stores：`store`、`files`、`chats`、`backups`、`characters`；提供 `dbGet/dbSet/dbDelete`、`fileGet/fileSet`、`characterGet/characterSet`、`getAllKeys`、`getStorageUsage`；会话索引/消息读写（见 §4）；旧会话键迁移与角色 ID 变更迁移 `migrateChatSessionStorage`；只读搜索遍历 `getAllChatSessionsForSearch()`（不初始化/不补建会话）。
- `localFriendStorage.ts`：本地角色管理。`local_friends_list` 存角色对象数组（解析后的数据 + `role_play.id`）；`friend_meta`（localStorage）存顺序/来源/共享标记；`characters` object store 存原始卡片文件 blob（JSON 或 PNG，编辑后重写为 PNG/JSON 保留嵌入数据）；`getLocalFriends`、`addLocalFriend`、`createLocalFriend`、`updateLocalFriendData`、`removeLocalFriend`、`importRawFile`、`exportCharacterFile`、`getCharacterSourceType`、`getFriendAvatar`、`saveCharacterImage`。注意：`removeLocalFriend` 目前不清理该角色聊天会话。
- `characterImport.ts`：角色卡解析与导出——PNG 块读取（tEXt/zTXt/iTXt，base64/zlib）、`parseCharacterFromPng`、`normalizeCharacterData`（V2/V3/扁平字段归一化：`greeting→first_mes`、`world_info→character_book.entries`、`regex_scripts→extensions.regex_scripts`、纯 `#tag` creator_notes 提取标签）、`exportCharacterAsPng`（写 `chara_card_v2`/PNG）、`exportCharacterAsJson`、`writePngChunks`。
- `defaultCharacters.ts` + `src/bundledCharacters.ts`：内置角色安装/更新。`bundledCharacters` 定义 `{ id, json, image, since, revision?, legacyHashes?, legacyRepairs? }`；localStorage 记录总初始化标记、版本、每张卡修订号与内容指纹；安装逐个记录进度、失败重试，不重新安装用户删除的卡；只升级未改动的内置卡（保留本地头像），只更新未聊天会话的开场白（`refreshUntouchedGreeting`），当前角色通过 `eventBus` `friend-data-updated` 刷新。改内置卡内容需同步评估指纹/修订逻辑。
- `contextBuilder.ts`：`buildContext(options)` 组装 messages 与 temperature；`normalizeWorldInfo`、`processWorldInfo`（定义但当前未调用）、`compileRegexScripts`、`applyRegexScripts`。详细流程见 §5。
- `llmClient.ts`：`streamChat(config, messages, options, signal)` 支持 `openai`（SSE `chat/completions`）、`anthropic`（`/v1/messages`，带 `anthropic-version`/`anthropic-dangerous-direct-browser-access`）、`kobold`（有实现但 UI 仅提供 OpenAI 兼容/Anthropic）；`chat()` 聚合响应；`fetchModelList()`（Anthropic 返回空，失败吞错返回空）；`normalizeOpenAIBaseUrl()`（裸域名补 https；仅根路径补 `/v1`；自定义路径/带凭据/无法识别域名保持原样）。`verifyModel(config, signal)` 发一次极小真实请求（`Hi`、`maxTokens:10`、15 秒超时、支持外部取消），返回 `{status, code, message, elapsedMs, httpStatus?}`；HTTP 错误通过 `APIError` 保留状态码，区分 401/403、404、429、5xx 等。`testConnection()` 是旧的兼容包装。`parseSSEStream` 支持 chunk 跨 JSON 拆分、CRLF/裸 `\r`、无空格 `data:`、尾行、`[DONE]` 与错误事件，并在提前 break 或取消时取消底层 reader/连接；OpenAI/Anthropic 协议同时兼容忽略 `stream:true` 直接返回 JSON 的网关。
- `messageRenderer.ts`：`renderMessage`（Markdown/DOMPurify/CoT/正则/流式、HTML iframe 卡片、缓存上限 2000）；缓存按角色、内容、流式状态、正则脚本哈希区分；`cleanConfig` 为 DOMPurify 白名单。`regexUtils.ts` + `streamingRegexProcessor.ts` 负责正则编译、文本节点替换（跳过标签）、流式 1000ms 节流。
- `chatSearch.ts`：`normalizeMessageText`、`loadSearchSessions`、`searchLoadedSessions`（只读、scope all/current、最多 120 条、大小写不敏感子串匹配）。
- `theme.ts`、`backgroundService.ts`（IndexedDB `files` 下 `background_*`、`backgrounds_settings`）、`src/offline.ts`（SW 注册/更新状态机）、`backendMode.ts`、`config.ts` 等。
- `api/index.ts`：后端 HTTP 封装，默认纯前端模式不应走到（被 guard 拦截）。`dataTransferService.ts`/`storageService.ts`/`chatBackupService.ts` 中的整包备份/恢复工具存在但当前界面未接入。

### 3.4 其他

- `src/locales/`：`types.ts` 定义消息结构，`zh-CN.ts`、`en-US.ts` 为文案；`useI18n()` 封装 `t/locale/setLocale`；浏览器语言决定初始 locale，存 `app_language`。
- `src/style.css`：全局样式、主题变量、气泡/布局/键盘相关 CSS。
- `vite.config.ts`：`base` 开发 `/`、生产 `/role-play/`；`__APP_BUILD_TIME__` 注入；生产启用 `VitePWA`（`injectRegister: false`，由 `offline.ts` 注册；`skipWaiting: false` 手动接管更新；precache 核心资源与白名单模块；runtimeCaching 仅同源 `/role-play/assets/*-hash.(js|css)` CacheFirst；不缓存模型/登录/同步）；`mobileAvatars()` 构建时仅对 `bundledCharacters` 图片用 `sharp` 生成 480px WebP 到 `avatars/<id>.webp`；开发 server 端口 3000、host 0.0.0.0、代理 `/api`→`http://localhost:3001`、`/local-llm`→`http://127.0.0.1:3425`（rewrite 去掉前缀）。
- `.github/workflows/static.yml`：push `master` / 手动触发；Node 22、`npm ci`、`npm run build`，upload-pages-artifact（名称 `github-pages-${run_id}-${run_attempt}`）→ deploy-pages（按相同名称等待并部署）。

## 4. 数据存储

### 4.1 IndexedDB（`SillyTavernDB` v4）

| store | 内容 |
|---|---|
| `store`（KV） | 通用键值：`model_configs`、`role_play_user_data`、`backgrounds_settings`、`app_settings`、`themes`、`active_theme`、`secrets`、`authors_notes`、`context_templates`、`instruct_templates`、`quick_replies`、`groups`、旧数据迁移标记 `_storage_migrated_v4` 等 |
| 同上（会话索引） | `silly_tavern_chat_index_<characterId>` → `ChatSessionMeta[]`（按 `updatedAt` 倒序返回）；`silly_tavern_chat_session_<sessionId>` → `ChatMessage[]`；旧键 `silly_tavern_chat_<characterId>` → `ChatMessage[]`（懒迁移） |
| `files`（blob） | 聊天自定义背景图 `background_<name>` 等；`character_img_` 前缀的历史数据可能存在但当前角色文件主要走 `characters` store |
| `characters`（blob） | 角色原始文件（JSON/PNG），键为角色 id（`role_play.id` 或原在线 id） |
| `chats` / `backups` | 旧聊天记录/备份结构（`ChatRecord`、`BackupRecord`），默认主流程基本未使用 |

`dbSet` 对写入值做 `JSON.parse(JSON.stringify(value))` 去除 Vue 响应式代理；会话事务 `chatTransaction` 以读写事务保证索引与消息一致性（见 `db.ts`）。修改存储结构时需提升 `DB_VERSION` 并考虑旧用户数据兼容/迁移。

### 4.2 localStorage（节选）

- UI/偏好：`color-mode`、`app_language`、`sidebarOpen`、`role_play_show_suggestion_button`、`role_play_show_quick_switch_button`、`role_play_auto_switch_after_send`。
- 称呼/身份：`role_play_local_user_name`（本地称呼）；后端模式还有 `user_token`、`user_data`。
- 角色/会话：`local_friends_list`（角色列表缓存）、`local_characters_list`、`friend_meta`、`role_play_last_character_id`、`role_play_active_chat_<characterId>`、`role_play_recent_conversations`（最多 6）、`role_play_unread_sessions`、`role_play_scroll_positions`、`role_play_chat_search_history`（最多 6）。
- 模型：`active_model_config_id`；旧兼容键 `role_play_use_custom_model`、`role_play_selected_model`、`role_play_custom_model_config`、`role_play_api_url`、`role_play_api_key`、`role_play_default_model`、`role_play_unique_models`。
- 内置角色：`role_play_default_characters_v1_initialized`、`role_play_default_characters_v1_initialized:<id>`、`role_play_bundled_characters_version`、`role_play_bundled_card_revision:<id>`、`role_play_bundled_card_hash:<id>`、`role_play_bundled_card_backup:<id>`。
- 数据迁移：`migrateFromLocalStorage()` 一次性迁移旧键到 IndexedDB（`_storage_migrated_v4`）。

## 5. 关键数据流

### 5.1 发送消息与流式回复

1. `ChatInput` 触发 `ChatView.handleSubmit(text)` → `chatStore.sendMessage(text)`；空称呼时先弹起名弹窗；若开启“发完切对话”且发送成功，再调用 `switchToQuickConversation()`。
2. `sendMessage`：检查当前角色、会话、加载/流式状态；验证自定义模型配置（`api_url/api_key/default_model`）；`pinFriendToTop(characterId)`；追加用户消息与一条空 assistant 占位消息；立即 `persistMessages`（只存非空非系统消息，过滤旧测试标记）；计算 `historyForApi`（截掉最后两条占位）；异步 `void executeStream(captureTarget(), content, historyForApi, allMessages, initialSave)`，立即返回 true。
3. `captureTarget()` 固定 `{ character, sessionId, custom, builtin }`；`executeStream` 以 `sessionKey` 注册到 `backgroundStreams`，等 `initialSave` 完成后再请求（防快速切换时串写）；`buildLocalContext` → `buildContext` → `streamChat`（或后端 `v1Api.chatCompletions`）；逐 chunk 更新 `ctx.messages` 与 `ctx.streamingContent`，若仍是当前会话则通过 rAF `syncStreamToView` 同步到视图。
4. 结束（或中止）：停止计时器；如果无内容则移除空助手消息；否则 `persistMessages` 存回**发起时的** `characterId/sessionId`；从 map 移除任务；若仍是当前会话同步最终消息；若正常完成且用户已切走 → `setUnread(true)`；若正常完成 → `void generateSuggestions(true, target, ctx.messages)`；错误在仍为当前会话时写入 `error`，`ChatView` watch 显示错误 toast（API Key/配置相关会自动打开模型配置）。
5. `abortStream()` 只中止当前会话的 AbortController 并置 `error='已终止'`。重新生成 `regenerateFrom(userIndex)` 构造截断后的消息列表，再走 `executeStream`（不修改原用户消息）。
6. 分页：`displayedMessages` 取 `messages.slice(displayOffset)`；`loadMoreMessages` 每次 +10 并在超出后 `isDisplayAll`；`resetPagination` 回到最近 10 条。滚动位置通过 `saveScrollPosition(sessionKey, top)` 存 localStorage。

### 5.2 上下文组装（`buildContext`）

输入：`character, history, userMessage, userName, userWorldInfo, userPresets, userRegexScripts`。实际顺序：

1. `systemPromptParts`：按 `order` 排序的启用预设（名为 `破限` 的预设直接 push 内容，其余放到后面 `[System Presets]` 段）→ `system_top` 世界书 → `global_note` → 其余预设 → `before_char` → `[Character]` 名称/描述/性格/场景/示例 → `after_char` → `after_system` → `[User Info] Name: ...`。所有启用世界书被 `normalizeWorldInfo` 后按 `position` 分组，组内按 `order` 排序；**没有调用 `processWorldInfo`**（关键词/概率等筛选未接入）。
2. 若预设 `破限` 启用，会在 messages 中注入一组固定 user/assistant 示例对话（历史兼容）。
3. 若历史首条不是 `first_mes`，插入开场白 assistant 消息。
4. 历史消息逐个加入（角色名用 `msg.name` 或角色名）。
5. `at_depth` 世界书按深度从最新消息回溯插入；`user_top` 与 `assistant_top` 世界书分别加入（`after_initial` 也有处理）。
6. 最后加入本次 `userMessage`。`temperature` 取 `character.temperature ?? 1`返回。

> `src/stores/chat.ts` 的 `sendMessage/regenerateFrom` 中保留了 `config.chatMaxHistory` 截断分支，但当前 `CustomModelConfig` 并无该字段（恒为 undefined），实际不会截断。

### 5.3 消息渲染

`ChatMessage.vue` 计算 `renderResult = renderMessage({ content, role, userName, compiledRegexScripts, isStreaming, includeCot: role==='assistant' })`：

- `cotParser.parseCot` 提取 `<think>`/`<cot>` 内容（带缓存 2000）并从正文移除；主文本替换 `{{user}}`。
- 流式时用 `StreamingRegexProcessor.process(..., true)`（1000ms 节流），结束后 `applyRegexScriptsToHtml` 完整处理；正则脚本由 `compileRegexScripts` 合并角色脚本与用户全局启用脚本（`ChatView.compiledRegexScripts`；`globalRegex` ref 当前为空）。`applyRegexScriptsToHtml` 按 `placement`（1 用户、2 AI）过滤，`promptOnly && !markdownOnly` 跳过，然后只在 HTML 文本节点上替换（跳过标签）。
- `marked` 转 Markdown，`DOMPurify.sanitize(html, cleanConfig)`；流式含标签且无代码块时直接消毒；结束后检测 HTML 文档/代码块/复杂脚本块，生成 `iframe[sandbox="allow-scripts allow-forms ... allow-same-origin ..."]`（`buildExecutableHtmlDocument` 注入 viewport、基础样式、jQuery、高度自适应脚本、`triggerSlash` 桥接）。
- 渲染缓存：`renderMarkdownCache`/`htmlFrameDetectionCache` 上限 2000；脚本哈希改变时清空缓存。`ChatMessages.vue` 用 `v-memo` 控制气泡重绘；滚动相关逻辑在 `ChatMessages`（`layoutTurn` 本轮从导航栏下开始、`restoreScrollPosition` 每会话保存、`scrollToMessage` 搜索定位高亮 2.4s）。
- `ChatView` 暴露 `window.triggerSlash(text)` 供卡片 iframe 调用 `chatStore.sendMessage(text)`。

### 5.4 模型配置与模型选择

- `useCustomModel` 在 `ChatView` 中初始化（`loadCustomModelsFromStorage = initializeCustomModelConfigs`）：`modelConfigStore.load()`；无配置时尝试迁移旧 `chatStore.customModelConfig`（非旧默认预置且有内容）或创建空白配置；若当前会话绑定了配置则恢复并激活；`syncActiveConfigToChat(initialModel)` 将凭据与当前模型写入 `chatStore.customModelConfig`。
- `ChatView.handlePickerSelectModel(option)`：内置选项 → 未登录走登录流程/后端切换；自定义选项 → 若配置不同先 `selectCustomModelConfig(configId)`，再 `updateCustomModelConfig('default_model', option.value)`。`syncActiveConfigToChat(modelOverride)`：不传 override 时保留 `chatStore.customModelConfig.default_model`，只更新凭据；传 override 才改模型（避免编辑 Key 把当前对话已选模型重置）。
- `CustomModelConfigModal`：支持 3–4 行快速粘贴（`applyQuickConfig`，粘贴即试，省略模型时调用 `fetchModels` 选中首个；成功后提示可手动验证，不会自动发验证请求）；配置名/提供商/URL/Key/模型；`normalizeOpenAIBaseUrl` 在 blur 时规范化 OpenAI URL；新增/复制/设为默认/删除/使用此配置；移动端 tab。模型字段旁有「获取模型」和「验证模型」两个按钮（手机端两等宽按钮并排），「验证模型」调用 `useModelValidation().validate` 时先让 `SearchableSelect.commitCurrent()` 提交防抖中的手输模型名，再取配置草稿验证；修改字段/切换或删除配置/关闭弹窗时自动 `reset()`，不阻止保存。
- `ModelPickerChip`：展开后的标题区有紧凑的「验证模型」按钮，只在 `activeConfigId` 非空（默认纯前端的自定义模型）时显示；`ChatView.currentModelVerificationConfig` 把当前对话生效的 `{provider, api_url, api_key, default_model}` 作为 `currentConfig` 经 `ChatInput` 传入；验证使用 `useModelValidation`，关闭/切换模型/配置变化时重置。后端内置模型不显示该按钮。
- 每会话绑定：`setSelectedModel`/`setUseCustomModel`/`setCustomModelConfig`/`setCustomConfigId` 都调用 `persistSessionModelBinding()` 写回当前会话索引的 `modelBinding`（不存 Key）；`selectCharacter`/`switchChatSession`/新建/删除/分支后 `applySessionModelBinding(sessionId)`；旧会话无绑定则用当前全局设置固化为自己的绑定。

### 5.5 搜索

`ChatSearchModal` 打开时 `loadSearchSessions(props.characters, userName)`：`getAllChatSessionsForSearch()` 用只读游标遍历 `store` 中 `silly_tavern_chat_index_*` 与 `silly_tavern_chat_session_*`，只保留已存在于角色列表的 characterId（`searchCharacters` 由 `ChatView` 汇总 `friendCharacters`、当前角色、`userCharacters`、`localCharacters`、`characters`、`sharedCharacters` 去重），规范化正文并过滤非 user/assistant 或无文本消息。`searchLoadedSessions` 计算匹配（scope all/current，max 120，返回 total/truncated）。点击结果 → `ChatView.handleSearchResultSelect` → `chatStore.switchToConversation(characterId, sessionId)` → `while (displayOffset>0) loadMoreMessages()` → `nextTick` 后最多 12 次 rAF 调 `ChatMessages.scrollToMessage(messageId)`；失败 toast `chat.search.messageMissing`。搜索页自身监听 `visualViewport` 的 resize/scroll + 120ms 定时同步高度/偏移。

### 5.6 角色导入/创建/编辑/导出

- 导入：`ChatSidebar` 文件 input 或粘贴 JSON → `ChatView.onImportCharacter(files)` → `useCharacter.handleImportUserCharacter(files)` → 逐个 `importRawFile(file)`（`localFriendStorage`）：读取字节判断 PNG 魔数/JSON；`parseCharacterFile` 解析 PNG 内嵌角色数据或 JSON → `characterSet(newId, normalizedFile)` 存原始文件 → `addFriendMeta(newId,'import')` → `loadLocalFriends()`；返回成功/失败数。成功后写 localStorage `role_play_character_imported_at` 并通过 `storage` 事件通知同源其他窗口刷新角色列表（`refreshImportedCards`）。
- 创建/编辑：`CharacterForm.vue` 模型（name/tags/description/first_mes/creator_notes/personality/scenario/temperature/character_book.entries/regex_scripts + 嵌套编辑器）；`CharacterModal` 调用 `useCharacter.saveCharacter` → 本地 `createLocalFriend`（`saveCharacterData` 把头像与数据写 PNG/JSON 到 `characters` store）或 `updateLocalFriendData`；编辑当前角色后 `chatStore.selectCharacter` 刷新。
- 导出：`CharacterForm.handleExport` → `ExportFormatModal` 选择 image/json → 根据 `getCharacterSourceType` 走原文件或 `exportCharacterAsPng`/`exportCharacterAsJson`（PNG 嵌入 `chara_card_v2`）。
- 内置角色安装/更新见 §3.3 `defaultCharacters.ts`。

### 5.7 PWA 与移动端

- `src/offline.ts`：仅 `import.meta.env.PROD && 'serviceWorker' in navigator` 支持。`prepareOffline(manual)` 注册 `${BASE_URL}sw.js`（`updateViaCache:'none'`），状态 `unsupported/installing/ready/update/failed/applying`；更新就绪时 `sync` 设 `update` → UI 显示“新版已就绪 · 立即更新/稍后”；`applyUpdate` 向 waiting SW 发送 `{type:'SKIP_WAITING'}` 并监听 `controllerchange` 后 `location.reload()`；每 30 分钟/可见性变化（>60s 节流）/online 重新检查。
- `src/main.ts`：键盘适配（`setViewportHeight` 综合 visualViewport、layout height、`virtualKeyboard.boundingRect`；`androidApp`/MIUI standalone 下 `trackAppKeyboard` 覆盖模式与轮询；`checkChatKeyboard` 90ms 兜底设置 `--chat-height-limit` 与 `data-chat-keyboard-fallback`；`dismissChatKeyboard` 在 Esc/GoBack/点击非交互区域/按输入框内下拉按钮时 blur；`focusout` 若转到发送按钮内延迟清除避免按钮先移走；`touchmove` 阻止不可滚动区域回弹）。聊天页布局高度使用 `--app-height`；`style.css` 中相关选择器配合。
- `ChatMessages.vue`：`ResizeObserver` 监听滚动容器，键盘改变高度时保持贴底；发送一轮时 `turnId` 对齐到导航栏下方；`ChatSearchModal` 独立跟随 `visualViewport`。

## 6. 常见任务指南

| 想改什么 | 先看这些 |
|---|---|
| 聊天发送/重生成/流式状态 | `stores/chat.ts`（executeStream/sendMessage/regenerateFrom/abortStream）、`utils/contextBuilder.ts`、`utils/llmClient.ts`、`ChatMessages.vue`/`ChatMessage.vue` |
| 会话/分支/快捷切换/未读 | `stores/chat.ts`（sessions/backgroundStreams/unread/quickSwitchTarget）、`utils/db.ts` 会话键与事务、`ChatSessionModal.vue`/`ChatSidebar.vue`/`ChatView.vue` |
| 模型配置/选择/每会话绑定 | `composables/useCustomModel.ts`、`stores/modelConfig.ts`、`CustomModelConfigModal.vue`、`ModelPickerChip.vue`、`ChatView.handlePickerSelectModel`、`stores/chat.ts` binding 方法 |
| 模型可用性验证 | `utils/llmClient.ts`（`verifyModel`/`parseSSEStream`/`APIError`）、`composables/useModelValidation.ts`、`ModelValidationStatus.vue`、`CustomModelConfigModal.vue`、`ModelPickerChip.vue`、`ChatInput.vue`、`ChatView.currentModelVerificationConfig` |
| 消息渲染/正则/思考块/HTML 卡片 | `utils/messageRenderer.ts`、`utils/regexUtils.ts`、`utils/streamingRegexProcessor.ts`、`utils/cotParser.ts`、`ChatMessage.vue`、`RegexEditor.vue` |
| 世界书/预设 | `utils/contextBuilder.ts`、`stores/userData.ts`、`WorldInfoEditor.vue`/`PresetEditor.vue`、`UserDataSettingsModal.vue`、`CharacterForm.vue` |
| 角色卡导入导出/内置角色 | `utils/characterImport.ts`、`utils/localFriendStorage.ts`、`utils/defaultCharacters.ts`、`bundledCharacters.ts`、`CharacterForm.vue`、`useCharacter.ts`、`ChatSidebar.vue` |
| 搜索/滚动/分页 | `utils/chatSearch.ts`、`ChatSearchModal.vue`、`ChatMessages.vue`、`ChatView.handleSearchResultSelect`、`db.getAllChatSessionsForSearch` |
| 主题/背景/语言/响应式 | `utils/theme.ts`、`stores/themeStore.ts`、`utils/backgroundService.ts`、`BackgroundSelectorModal.vue`、`locales/*`、`LanguageSelector.vue`、`style.css` |
| PWA/离线/部署 | `vite.config.ts`、`src/offline.ts`、`main.ts` 末尾、`.github/workflows/static.yml` |
| 移动端键盘/视口 | `src/main.ts`（视口与虚拟键盘）、`style.css`、`ChatMessages.vue`、`ChatSearchModal.vue`、`ChatInput.vue` |

新增界面文案三处同步：`src/locales/types.ts`、`zh-CN.ts`、`en-US.ts`（`LocaleMessages` 类型会提示缺失）。修改纯前端数据行为时，优先复用 `db.ts`/相应 store 的 API，不直接新增裸 localStorage/IndexedDB 访问。改动后更新 `docs/FEATURES.md` 与 `docs/FEATURES_EN.md`（功能/行为/限制/原因）或本文件（架构/数据流）。

## 7. 已知技术债与边界（写代码前务必知道）

- **世界书**：`processWorldInfo` 未接入 `buildContext`，所以所有启用条目都会进入上下文；主/次关键词、常驻、概率、正则、全词、大小写、扫描深度、逻辑过滤、分组、冷却/延迟、递归字段目前仅保存/透传。插入只用位置、顺序、深度。
- **正则**：只在显示层应用，不改写发往模型的 Prompt；只支持 `g/i/m` flags；`minDepth/maxDepth` 未使用；`promptOnly` 仅用于从显示层排除脚本。`compileRegexScripts` 在 `contextBuilder.ts` 与 `regexUtils.ts` 各有一份实现，注意不要误改未用版本。
- **上下文窗口**：无本地按 token/历史截断；`tokenCounter.truncateToTokenLimit` 未被使用；`chat.ts` 的 `config.chatMaxHistory` 分支实际为 undefined 不生效。统计 Token 为估算。
- **模型**：UI 只暴露 OpenAI 兼容/Anthropic（Kobold 仅存于 `llmClient`）；Anthropic `fetchModelList` 返回空（但 `verifyModel` 支持其真实请求验证）；「验证模型」会真实消耗少量额度，不自动触发，且依赖模型服务允许浏览器跨域；模型配置默认全空，不要预置 Key/第三方服务。`useCustomModel` 线程约束见 §5.4。
- **数据/备份**：`dataTransferService.ts`、`storageService.ts` 的整站/分类导入导出工具存在但未接入界面；界面可导出的是会话 JSONL/TXT、全局用户数据 JSON、角色卡 PNG/JSON。`removeLocalFriend` 不清理会话索引/消息。`src/api` 后端相关代码在默认模式被守卫/条件隐藏，不是默认可用功能。
- **类型检查**：`npm run typecheck`（`vue-tsc --noEmit`）当前约有 373 个历史错误（截至 2026-12-30 复查；主要为 `chat.ts`、`api/index.ts`、`views/admin/*`、旧组件未使用变量等）；`npm run build` 通过且不运行 vue-tsc。新增代码不要增加错误，不要顺手大规模修复无关历史错误。
- **测试**：无自动化测试；交付前至少跑 `npm run build`，对 UI 行为做实际验证。
- **大文件**：`ChatView.vue`/`chat.ts`/`localFriendStorage.ts` 很大，修改时避免重复状态或破坏会话隔离、模型绑定、后台流、滚动/键盘等不变量。
- **仓库卫生**：未跟踪的抓取页面、临时图片、空文件等不要提交；`docs/GIT_PUSH_AUTH.md` 是本机凭据说明（已 gitignore），不要提交。`public/` 下未被 `bundledCharacters.ts` 引用的文件不会自动被打包为内置角色，但会被 Vite 复制进本地 `dist/`，需注意清理。

## 8. 验证与交付清单

1. `git status --short` 仅包含本次相关改动；不提交临时/本机文件。
2. 更新文档（功能 → `FEATURES.md`/`FEATURES_EN.md`；架构 → 本文件/`AGENTS.md`；不要主动改 `README.md`）。
3. 运行 `npm run build`（必须成功）；需要时运行 `npm run typecheck` 并与历史错误基线对比；手动验证涉及交互。
4. `git add` 仅相关文件 → `git commit` → `git push` 当前分支（不强推）。
5. 核对 `git ls-remote origin refs/heads/<branch>` == `git rev-parse HEAD`；若推到 `master`，检查 GitHub Actions Pages workflow（build + deploy）`conclusion == success`，必要时访问演示站确认 HTTP 200。
