# Role-Play

[Chinese](FEATURES.md) | English

<img src="../public/pwa-192x192.png" alt="Role-Play Logo" width="128" />

Role-Play is a **frontend-only**, SillyTavern-style role-play chat application built with Vue 3 + Vite + TypeScript. It needs no backend and no login. Characters, conversations, model settings, and your display name all stay in the current browser.

Live demo: **https://lifebaii.github.io/role-play/**

> This document describes the features that are **actually available today**, and explains *why* key behaviors and changes exist. See [Recent improvements and rationale](#recent-improvements-and-rationale) and [Known limits](#known-limits-and-notes) at the end. For architecture, data flow, and a change guide aimed at developers, see [ARCHITECTURE.md](ARCHITECTURE.md) (Chinese).

## Characters and character cards

### Bundled characters

On the first visit, the following characters are imported into the browser's IndexedDB (assets live under `public/1/`):

| Character | Notes |
|---|---|
| `v1.96万神的亚狄斯Lite•Preview` | First-generation bundled character |
| `放开那个女巫` | First-generation bundled character |

> The formerly bundled `春暖江南：清溪春信` was removed from the bundled list on 2026-12-31: new users no longer receive it automatically, while existing installations keep the local character, sessions and edits untouched — it can be used or deleted like any regular character.

- Default characters load **in the background** after the chat page opens; the sidebar shows a loading note and offers a retry entry on failure. It also retries when the browser comes back online. Why: reading local sessions first makes startup faster, and a slow or offline network no longer blocks the whole page.
- Bundled characters are auto-installed **only once**. If you delete one, refreshing will not bring it back; clearing site data resets the first-run initialization. Why: removed defaults should not keep reappearing.
- Bundled cards are managed by **version (`since`) + revision (`revision`)**: new users receive newly added characters; existing users only upgrade bundled cards they have **not modified themselves**. Modified cards are never overwritten (the revision is simply recorded so the check is not repeated), and the user's local avatar is preserved.
- During a card update, only **untouched sessions** have their opening greeting rewritten (a session containing a single assistant message equal to the old greeting). Existing conversations are not modified. If the updated card is the character currently open, the chat is refreshed.

### Create, edit, delete

- Sidebar "Create" opens the character form: name (required), tags, description, opening greeting (with rendered preview), creator notes, personality, scenario, and Temperature (0–1); worldbook entries and character regex scripts can be added and drag-reordered.
- Edit the current character by clicking its name in the chat header, or the three-dot menu → "Edit character". You can upload/replace the avatar and delete the character.
- **Character image editor**: replace the image, auto-convert it to PNG, and embed character data into the PNG (a JSON-origin card becomes a PNG with embedded data; an image-origin card is rewritten with the new data).
- **Export character**: three-dot menu → "More" → "Export character" → choose "Image" or "JSON". PNG embeds `chara_card_v2` character data; JSON uses the same V2 wrapper. Existing characters are exported according to their original source type. Online-shared cards marked as online origin cannot be exported (in frontend-only mode all cards are local and can be exported).
- Deletion asks for confirmation. Character data and avatar are stored locally in the browser.

### Import characters

Use the sidebar "Import character card JSON / PNG" file input, or the "Paste" button (paste character-card JSON and confirm).

- Supports **JSON** and **PNG cards**. JSON accepts the Tavern V2/V3 wrapper (`{ spec, data }`) or flat fields. PNG parses `chara` / `character` / `ccv3` and other tEXt, zTXt, iTXt chunks (base64, zlib-compressed included), and also tries other text chunks that parse as data containing `spec`/`data`.
- Field normalization: `greeting` → `first_mes`; `world_info` → `character_book.entries`; `regex_scripts` moved into `extensions.regex_scripts`; if `creator_notes` consists purely of `#tag` tokens, they are extracted as tags.
- A plain image with no embedded data can still be imported: it becomes a character named `Unnamed` using that image as avatar, ready for editing.
- Desktop supports selecting multiple files and importing them one by one. Invalid files do not block others; success/failure counts are reported in a toast.
- **Android / MiuiBrowser desktop PWA**: uses a native single-file picker (these environments do not implement multi-file selection and do not reliably support scripted activation of the file manager). In standalone mode an "Import in browser ↗" link opens `#/chat?import=card` in a normal browser tab; after importing there, returning to the PWA refreshes the character list. Same-origin windows only share an import-completed marker in localStorage; the card content is still read from IndexedDB.

## Conversations and messages

### Multiple conversations per character

Each character can have many independent conversations:

- Entry points: the "Conversations" list under the character in the sidebar (recently updated order, message counts, create, click to switch, duplicate, unread dot, replying indicator); the current conversation title below the character name in the chat header (opens the conversation manager); and the three-dot menu ("New chat", "Duplicate current chat", "Manage chats").
- **New conversation** starts with the character's opening greeting (if any). **Duplicate** copies all messages and the conversation's model binding. **Rename**. **Delete** (deleting the last one automatically leaves a fresh conversation with the greeting). **Clear all conversations** keeps the character and resets to a new conversation.
- Titles are derived automatically from the first user message (max 30 characters), so greetings are not used as titles. The list shows title, preview, message count, update time, and the bound model when present. Empty/new conversations persist their greeting immediately so the list count matches reality.
- **Branch from a reply**: click the branch button (second from the left, right after "Regenerate") on any completed assistant message. A new independent conversation is created with the history up to and including that message, titled `"Original title (分支)"`, inheriting the model binding. Why: when you want to keep the current direction and try another storyline, there is no need to duplicate the whole chat and delete later messages by hand.
- Conversations that are currently generating cannot be deleted, duplicated, or cleared. Switching away does not stop a background reply; it still finishes and saves into its own conversation.
- Legacy single-chat records (one history per character) are migrated into a default conversation on first access. Session indexes and messages are written inside IndexedDB transactions to serialize updates across tabs and rapid switching; a late background write never recreates a deleted conversation.

### Per-conversation model binding

- Every conversation remembers its own model selection: whether to use a custom model, built-in model ID, custom config ID, and the concrete model name (API keys are **not** copied; only the config ID is referenced).
- Switching the model or config from the chip next to the input affects only the current conversation. On switching, the current binding is saved first, then the target conversation's binding is applied.
- Old conversations without a binding inherit the current global choice once and are pinned immediately, so other conversations cannot hijack them later.
- When a generation starts, the conversation, model, and credentials are snapshotted, so changing models/conversations mid-stream cannot cross-talk. Why: parallel role-plays often use different models; a single global selection overwrote each other.

### Message actions

- Every message can be **copied**, **edited**, and **deleted** (with confirmation). Editing offers "Save" or "Send"; "Send" regenerates the reply from the edited user message.
- **Regenerate**: an assistant message can regenerate that turn (starting from the preceding user message); a user message can also be regenerated from that point. The Stop button aborts an in-progress reply.
- **Continue button**: when the input is empty and nothing is generating, the send button becomes "Continue"; clicking it sends "继续" so the character continues the reply.
- Greetings can also be copied, edited, and deleted. While streaming, a typing animation and elapsed seconds are shown; the complete message appears when finished.
- Streaming bubbles grow naturally; long text/links wrap, tables scroll horizontally, and code blocks keep line breaks on mobile. Why: the old streaming layout constrained bubble height and caused clipping or horizontal overflow.
- **Pagination and scrolling**: each conversation shows the latest 10 messages first; scrolling to the top or clicking "Load more" loads 10 more while preserving scroll position. With more than 30 messages, returning to the bottom automatically collapses back to the latest 10; floating "top/bottom" buttons appear on the right. Scroll position is saved per conversation. A newly sent turn is aligned below the header, while restoring/switching history does not force-scroll to the top; auto-follow only happens when already near the bottom.

### Message rendering

- Markdown via `marked`, sanitized via `DOMPurify`; images are lazy-loaded.
- `<think>` / `<cot>` blocks are parsed into a separate collapsible "thinking process" panel showing the character count, instead of mixing into the main reply.
- `{{user}}` is replaced with the name you set in "What should characters call you in the story?".
- **Interactive HTML character cards**: messages containing a full HTML document, HTML code blocks, or complex scripted HTML render inside a sandboxed iframe whose height is measured automatically. The iframe allows scripts, forms, popups, etc. so interactive card widgets work, while `sandbox` isolates it from the parent page. Elements with `data-slash` can call the host's `triggerSlash` to send a message.
- **Regex scripts** run in the rendering layer: character-card scripts followed by global/user scripts, in order. During streaming, rendering is throttled to 1 second and a full pass runs after completion. Editing scripts or toggling them changes the render-cache hash so caches are invalidated. Why: the old cache key referenced nonexistent fields, so edited scripts did not update existing messages.

### Background replies, unread markers, and quick switching

- **Per-session background generation**: replies and "suggested replies" run independently per character + conversation. Switching to another character or conversation lets the original generation continue and save back to its own conversation. If it finishes while you are elsewhere, a red unread dot appears on the character avatar, sidebar conversation list, conversation manager, and quick-switch button. Conversations currently generating show a pulsing green dot and "Replying…" in the sidebar. Why: previously there was a single global generation task, so switching characters could interrupt it or write the reply to the wrong place.
- **Suggested replies**: the lightbulb button beside the input toggles the suggestion panel. After each successful reply, suggestions refresh once automatically (up to 5, parsed from semicolons/newlines/JSON). The panel can be manually refreshed, closed, or clicked to send a suggestion. The same context snapshot reuses existing suggestions instead of re-requesting; switching/canceling aborts stale requests. The three-dot menu can hide the suggestion button permanently (saved locally).
- **Quick-switch button**: the criss-cross arrow beside the input flips between your two most recently used conversations, including across characters; up to 6 recent conversations are remembered. With no history yet, it falls back to the current character's most recently updated other conversation, then other characters' last active conversation, so it works right after upgrading without switching manually first. Missing/deleted targets are skipped and cleaned up. The button shows a red dot for an unread target or a green pulsing dot for a replying target, and its tooltip names the target. It is disabled while loading or while a conversation-manager action is in progress.
- The three-dot menu includes a "Quick-switch button" toggle to show/hide it, and an "Auto-switch after sending" toggle (off by default) that switches to the most recently used other conversation after a successful send, handy for advancing several storylines in turn.
- **Conversation stats**: three-dot menu → "Statistics" shows the current conversation's message count, total character count, and estimated tokens (about 1.5 tokens per CJK character, 4 characters per token otherwise, plus per-message overhead; the dialog notes it is an estimate).

### Chat history import/export

- Three-dot menu → "Export" downloads the current conversation as **JSONL** (one message JSON per line, re-importable). "Export plain text (TXT)" downloads only message contents for reading; it cannot restore structure.
- Three-dot menu → "Import" accepts `.jsonl` / `.json`, parses it as JSONL, and **overwrites the current conversation**. Import is refused while a reply is streaming or still being persisted. Both operate on the **current conversation only**, not all conversations of the character.

### Conversation search

- The magnifying glass at the top right opens a local-only search page with scopes "All conversations" (all local sessions of all characters) and "Current conversation".
- It searches user and assistant message text: `{{user}}` is substituted, `<style>`/`<script>`/`<think>`/`<cot>` and HTML tags are stripped, common entities decoded, then case-insensitive substring matching runs. Matches show context ellipses and highlighting; results are ordered by session update time and display character name, conversation title, a "Me" badge for user messages, and a snippet.
- At most the first 120 results are shown, with the true total hit count and a truncation notice; loading, read-error retry, and empty states are included.
- Clicking a result closes search, switches to that character and conversation, loads all pages, scrolls to the message, and briefly highlights it. Deleted targets or missing messages show "this message no longer exists".
- Search reads are read-only (no creating or modifying characters/sessions). The input focuses automatically; pressing Enter or clicking a result with hits records the search term. Up to 6 recent searches are kept locally and can be cleared.
- The search overlay tracks `visualViewport` height/offset directly, syncing every 120 ms, so mobile IME show/hide resizes it immediately without covered inputs or leftover blank space. Why: the chat page's keyboard fallback variables are unsuitable for the search page, and some Android browsers do not emit usable events when the IME closes.

### Background and error messages

- **Chat background**: three-dot menu → "Switch chat background". Options: "Character background" (the current character image), "Theme plain color", or custom images uploaded locally (stored in IndexedDB, multiple allowed, deletable). The background follows character switches automatically.
- **Copyable errors**: error toasts can be copied by click, Enter, or Space; they auto-dismiss after 10 seconds and can also be dismissed early by clicking elsewhere or pressing Esc. Error dialog content is also click-to-copy (Clipboard API first, hidden-textarea fallback in insecure contexts). Why: API errors are long and impractical to retype, but they should not stay forever and block the UI as before. Success toasts disappear after 3 seconds. API-key/model-config errors automatically open the model configuration dialog.

## Models and context

### Model configuration

- Open via the model chip next to the input → "Model settings" at the bottom, or automatically when unconfigured.
- Custom models are used by default (frontend-only mode enforces this; built-in model service requires the backend). New configs start **completely blank** with no preset third-party service or API key. Each config has: name, provider (**OpenAI compatible** / **Anthropic**), API URL, API key (password field), model name.
- Multiple configs: add, activate, set default, duplicate, delete. Editing credentials of the active config does not accidentally change the model already selected for the current conversation; only explicitly changing the "Model" field switches the active model.
- **Model name can be typed, searched, or chosen from a list**, and any custom name can be entered manually. "Fetch models" calls `/models` on the OpenAI-compatible endpoint with a Bearer header; if the config has no model name yet, the first returned model is selected automatically. Failures show an error inside the dialog and you can still type a model. Anthropic model listing is not available; enter the model name manually.
- **3–4 line quick paste**: paste into "Quick paste config" (pasting applies it automatically, or click "Apply config"):

  ```text
  Config name
  API URL
  API key
  Model name (optional)
  ```

  Line 2 must be a valid HTTP/HTTPS address (a bare domain gets `https://`). Omitting the model triggers model discovery and selects the first one. This shortcut always writes the OpenAI-compatible provider; choose Anthropic in the form below for Anthropic.
- **API URL normalization**: OpenAI-compatible URLs without a scheme get `https://`; `/v1` is appended only for a root path (`/`), while custom gateway paths are preserved, so `https://gateway/xxx` is not mangled. Inputs with credentials or unrecognizable hostnames are left as-is. Switching provider only changes the protocol field and never clears the API URL. Why: newcomers often enter `api.openai.com`, while relay gateways often have custom prefixes.
- **Model chip**: even without pressing "Fetch models", every config's default model is visible (default models are merged with fetched lists). On narrow screens the chip shows only an icon; expanding it shows the current model, config name, and all selectable models. Selecting writes to the current conversation's binding; the bottom entry opens full configuration management. Why: the old chip only showed fetched models of the active config and displayed "No models" otherwise, and model selection was scattered across several controls.
- **Verify model (availability check)**:
  - Next to the Model field in the model config modal, a "Verify Model" button sits beside "Fetch Models" (two equal-width buttons on mobile). Clicking it sends one minimal real inference request (`Hi`, tiny token limit, 15 s timeout, cancellable) using the **current draft values in the form** (including unsaved edits and a manually typed model name). Success shows "Model available (x.xs)"; failure shows an inline reason below the buttons that can be copied by click/Enter/Space, covering 401/403 invalid key, 404 model/URL not found, 429 rate limit/quota, 5xx server errors, empty response, network/CORS failures, invalid URL and timeout.
  - Changing provider/API URL/API key/model name, switching/deleting config, or closing the modal cancels an in-flight check and clears stale results so they never refer to old settings. Verification never blocks saving and is never automatic (quick paste hints that you can verify manually). Each check consumes a small amount of quota.
  - The expanded model chip header also has a compact "Verify Model" button to quickly check the **model currently bound to this conversation** (shown only for custom models, not backend built-in models). "Fetch Models" only checks that the model list can be fetched; "Verify Model" sends a real request to prove the model can be called. Why: the form lets you verify a draft and fix errors in place, while the chip allows a quick re-check of the current model.
- All model configs are stored in the browser's IndexedDB. API keys are never shipped with the repository or sent to this project's server (requests go directly to the model API URL you enter; that service must allow browser cross-origin requests).

### How context is assembled

When sending, the request is assembled locally (`src/utils/contextBuilder.ts`):

1. A System message assembled in a fixed order: enabled global presets in ascending order (a preset literally named "破限" is placed first, with an extra fixed legacy sample dialogue injected into the message list); then `system_top` worldbook, `global_note` worldbook, the remaining presets (inside `[System Presets]`), and `before_char` worldbook; the character definition (name, description, personality, scenario, example dialogue); then `after_char` and `after_system` worldbook; finally `[User Info]` with your name.
2. If the history does not contain the greeting, the character's `first_mes` is added as an assistant message.
3. History messages (excluding the just-sent user message), using the conversation's names.
4. `at_depth` worldbook entries, counted back from the newest message; `user_top` is inserted before the user message and `assistant_top` after it.
5. The current user message.

- The character's Temperature is sent with the request. Custom-model streaming parses SSE (OpenAI-compatible `choices[0].delta.content`; Anthropic `content_block_delta.delta.text`).
- The current version does **not** truncate history locally by max context/tokens (the old "max context size" setting is not wired into the send path); whether a long conversation can be sent depends on the model provider's context window.

### Global presets

- Sidebar bottom gear "Settings" → "Presets" tab. Create, edit, delete, enable/disable, drag-reorder. Each preset has a name, prompt content, sort order, and enabled state. Export/import JSON per category (import replaces the current preset list), or use the bottom combined export/import of "presets + worldbook + regex scripts" as `user_data.json`.
- Enabled presets ordered by sort value are joined into the System prompt as style/rule instructions. A preset named "破限" receives special legacy sample-dialogue injection.

### Worldbook

- Two sources: the card's own `character_book.entries` (managed in the character edit form: add/edit/delete, enable, drag-reorder) and the global worldbook (Settings → "Worldbook": create/edit/delete, enable, drag-reorder; single-category or combined JSON import/export).
- The editor lets you enter: name/comment, primary keys (comma separated), constant, trigger probability (%), insertion position (System Top, Global Note, before/after character, at depth, user/AI message top, before/after example dialogue, etc.), order, depth, regex matching, whole-word, case-sensitive, scan depth, secondary keys, logic filter, group/weight, preferential, sticky/cooldown/delay, recursion options, etc. These fields are saved with the card/backup.
- **What actually takes effect today**: `buildContext` collects **all enabled** entries from the character card and global worldbook, groups them by position, sorts by order, and inserts them (depth is used for at-depth insertion). In other words, every enabled entry currently enters the context; primary-key matching, constant, probability, regex/whole-word/case, scan depth, secondary keys, logic filters, group weights, sticky/cooldown/delay, and recursion are editable and persisted but not connected to trigger filtering yet (the `processWorldInfo` keyword function exists, but `buildContext` does not call it). Only enable entries needed for the current scene.

### Regex scripts

- Two sources: the card's `extensions.regex_scripts` (managed in the character form) and global regex scripts (Settings → "Regex scripts", single-category or combined JSON import/export, create/edit/delete, enable, drag-reorder).
- Fields: script name, regex (can be `/pattern/flags` or a separate `flags` field; only `g`/`i`/`m` are kept), replacement string (supports `$1`, `$2` capture groups), placement (User messages = 1 / AI messages = 2), Markdown only, Prompt only, min/max depth.
- Actual behavior: replacements run in the **message rendering layer**, in order, on user/assistant text (the stored text and the prompt sent to the model are not modified). Scripts with `markdownOnly=false` and `promptOnly=true` are skipped for display; depth fields are only stored. Rendering skips HTML tags and only processes text nodes to avoid regex replacements corrupting tag attributes; content after `<!DOCTYPE html>/<html>` is kept as-is.
- Streaming uses a throttled processor (1000 ms, cache up to 20 instances), and a full recomputation runs when generation ends so the final result matches what the editor shows.

## Appearance, language, offline, and mobile

- **Theme**: follows the system by default (`prefers-color-scheme`); the sidebar moon/sun button toggles light/dark and persists the choice. Theme colors are applied across the UI through CSS variables.
- **Language**: Chinese (zh-CN) and English (en-US). Initial choice follows the browser language; the sidebar language button switches manually and persists locally.
- **Responsive**: desktop sidebar is open by default and remembers collapse state; on mobile it defaults closed and opens as a drawer overlay, auto-closing after picking a character/conversation. Safe-area insets are respected.
- **PWA and offline** (Service Worker enabled in production builds only):
  - The manifest is standalone, portrait, with 192/512 icons. Core page/entry assets are precached; hashed lazy-loaded JS/CSS is cached at runtime with CacheFirst. Model APIs, login, and sync requests are **not** intercepted.
  - The app registers the Service Worker itself (`injectRegister: false`). A downloaded update does not take over automatically; the UI shows "New version ready · Update now / Later" or "Check for updates" at the sidebar bottom. Only after you confirm does the new version take over and reload **this window**; other windows that are chatting are not interrupted. Why: avoid force-reloading while a user is editing messages.
  - The sidebar bottom shows offline states: preparing, ready offline, checking, download failed retry, unsupported. It checks again when returning to the foreground or going online (visible checks at most once per 60 s, plus every 30 minutes).
  - Startup reads the last local character/session first without waiting for bundled downloads, so local conversations open offline.
- **Mobile IME adaptation**: computes the visible area from `visualViewport`, CSS variables (`--app-height` / `--vh` / `--viewport-top`), `virtualKeyboard` overlays mode and geometry events. For Android browsers/MIUI standalone PWAs that do not report keyboard height, a fallback reserves chat area height on input focus and revokes it on keyboard dismissal; a dropdown button in the input, tapping the message area, Esc, or Back dismisses the keyboard; the send button does not move out from under the finger on blur. Why: Android WebViews/PWAs report soft keyboards inconsistently (some only pan the viewport, some keep focus without resize), which caused covered inputs, leftover blank space, or wrong heights.
- **Performance/assets**: modals, character forms, search, etc. are lazy-loaded. The build generates 480px-wide WebP mobile avatars only for bundled characters (`sharp`) and never scans or bundles user-supplied cards. The About dialog shows the Beijing-time build timestamp. Development mode (`npm run dev`) registers no Service Worker and removes the manifest to avoid dev-cache interference.

## Data, privacy, and backups

- **Storage**: main data (character card files, avatars, conversation indexes/messages, model configs, presets/worldbook/regex, custom backgrounds) lives in the browser IndexedDB database `SillyTavernDB`. UI preferences, display name, last character, active config ID, recent conversations, unread markers, scroll positions, and search history live in localStorage. Legacy localStorage user data migrates to IndexedDB on startup.
- **Isolation**: per scheme + host + port + browser profile. Different devices, browsers, or profiles do not share data; the same browser profile on the same site shares one dataset.
- **Privacy**: API keys stay in the current browser and are sent only to the API URL you configured. Frontend-only mode makes no `/api` requests to this project (`installBackendRequestGuard()` rejects same-origin `/api` requests). Clearing site data deletes all local data irreversibly.
- **Display name**: there is no default guest name. It is requested on the first send/suggestion or when clicking the sidebar's "What should characters call you" entry, and can be edited in settings. It is used for `{{user}}` replacement and `[User Info]`.
- **Export/backup available in the current UI**:
  - Chat history: current conversation as JSONL (re-importable) or TXT (reading only); import overwrites the current conversation.
  - Presets, worldbook, regex scripts: each tab exports/imports JSON separately, and the bottom action exports/imports all three as `user_data.json` (import replaces the corresponding lists).
  - Character cards: export PNG/JSON from the character edit dialog.
  - There is **no** one-click whole-site backup/restore button in the current UI. A whole-archive helper (`storageService`) exists in the source but is not wired to the UI. Back up the items above separately.
- **Runtime modes**: this repository defaults to `VITE_BACKEND_ENABLED=false` (frontend-only). Backend-mode entry points exist in code (login, check-in, online characters, comments, likes, chat/user-data sync, built-in models, admin console) but require a companion backend and environment variables; the default build does not guarantee them. Frontend-only mode cannot securely share an API key or enforce server-side quotas; add a backend proxy if needed.

## Quick start

Requirements: Node.js 22 + npm.

```bash
npm ci          # install dependencies
npm run dev     # dev server: http://localhost:3000/#/chat
npm run build   # production build into dist/
npm run preview # preview the build
```

- LAN access: `http://SERVER_IP:3000/#/chat` (dev server listens on `0.0.0.0:3000`).
- Preview: `http://localhost:4173/role-play/#/chat` (production `base` is `/role-play/`; Vite picks another port if 4173 is busy; force one with `npm run preview -- --port=4173 --strictPort`).
- Dev proxies: `/api` → `http://localhost:3001` (companion backend); `/local-llm` → `http://127.0.0.1:3425` with the prefix stripped, for same-origin calls to a local model gateway (dev only), e.g. enter `/local-llm/v1` as the gateway URL.

## First use

1. Choose or import a character. On the first send (or when clicking the name entry at the bottom left), enter what characters should call you.
2. Click the model chip → "Model settings", create a config, and fill in your API URL, API key, and model name (or paste the 3–4 line quick config). The config dialog also opens automatically after saving your name if the config is incomplete.
3. Pick a model in the chip, then select a character from the sidebar and start chatting.
4. The three-dot menu offers background switching, conversation management, export/import, stats, and clearing the current conversation.

> New configs start completely blank; bring your own model API. The app embeds no API key and offers no default third-party service.

## Environment variables

Copy `.env.example` to `.env` (restart dev or rebuild after changes):

```env
# Companion backend API URL; empty in frontend-only mode (default /api)
VITE_API_BASE_URL=

# Enable the companion backend; keep false for frontend-only mode
VITE_BACKEND_ENABLED=false

# Show login/admin entries; only effective when VITE_BACKEND_ENABLED=true
VITE_SHOW_AUTH_ENTRY=false
```

## Deployment

- Pushing to `master` (or manual `workflow_dispatch`) triggers `.github/workflows/static.yml`, which uses Node.js 22 to run `npm ci` and `npm run build`, uploads `dist/`, and deploys to GitHub Pages.
- The workflow splits build/deploy into two jobs. The build artifact is named with `github.run_id` + `run_attempt` and reused by deploy, which explicitly waits for the matching artifact. Why: reruns previously could reuse stale artifacts or race artifact availability.
- Production `base` is `/role-play/`; the deployed URL is `https://lifebaii.github.io/role-play/`.

## Technology

Vue 3 · TypeScript · Vite 5 · Tailwind CSS · Pinia · Vue Router (Hash) · IndexedDB (native wrapper, no Dexie) · vite-plugin-pwa / Workbox · vue-i18n · marked + DOMPurify · vuedraggable · sharp (build-time mobile avatars for bundled characters)

## Recent improvements and rationale

| Improvement | What changed | Why |
|---|---|---|
| Repository cleanup (2026-12-31) | Unbundled `春暖江南：清溪春信` (existing installs untouched); removed 8 zero-reference legacy stores and 4 zero-reference utils (~2600 dead lines); dropped unused deps dexie, sortablejs and the obsolete @types/dompurify; deleted unreferenced `docs/imgs/` screenshots | Dead code and stale deps mislead search and maintenance; keeps docs consistent with the actual bundled characters |
| Multiple conversations | Multiple independent sessions per character with create/duplicate/rename/delete/clear/switch and legacy migration | One chat record cannot keep several storylines; branches/duplicates need isolated storage without message cross-talk |
| Per-conversation models | Model/config saved per conversation; old conversations inherit once then pin | Different conversations often use different models; a global selection overwrote each other, and an old binding used to pin the selection back |
| Per-session background generation | Replies and suggestions run independently, save back to their session, and mark unread | Switching should not interrupt generation or write A's reply into B |
| Quick switch / auto-switch | One-tap return to the most recent other conversation, hideable button, optional auto-switch after send | Advancing multiple characters/storylines in turn without hunting the list; users who do not need it can hide it |
| Cross-character search | Search all local sessions, jump/highlight, scope switch, recent searches | Old plots are hard to find in a long list; search is read-only |
| Branch from message | Create a new conversation from history up to a chosen reply | Keep the original direction and try another without duplicating and trimming messages |
| Regex edit consistency | Editor/display prefer `findRegex`/`replaceString`; render cache hashed from actual script content | Field priority was inconsistent and the cache key referenced nonexistent fields, so edits appeared not to apply |
| Error UX | Error toast/dialog click-to-copy; toast auto-dismisses after 10 s, outside click/Esc closes early | Long errors are easy to copy for support, yet do not block the UI forever |
| Suggestion stability | Refresh once per successful reply, reuse same-snapshot suggestions, cancel stale requests | Avoid duplicate generations and stale suggestions overwriting newer context, and reduce wasted requests |
| Streaming bubbles | Natural bubble growth; long text/links/tables/code wrap on mobile | Fixed heights clipped long replies and overflowed horizontally on mobile |
| Unified model chip | Merge each config's default model with fetched lists; icon-only on narrow screens | Default models are visible without fetching first; one clear selection entry |
| Blank model configs | New configs have no preset service; unused old LongCat presets are cleared while keeping config IDs/session links | Old public presets looked like a working service but failed without a key; keeping IDs preserves existing bindings |
| API URL normalization | Bare domains get `https://`; only root paths get `/v1`; custom paths preserved | Fewer invalid addresses for beginners while supporting relay gateway prefixes |
| Local dev proxy | Dev-only same-origin `/local-llm` → `127.0.0.1:3425` | Direct browser calls to a local model gateway are often blocked by CORS |
| Model availability verification | "Verify Model" next to the Model field in the config modal and a compact current-model check in the model chip header; sends one minimal real request from draft values with 15 s timeout/cancel/elapsed time/copyable errors; also fixes streaming parsing for bare \r, spaceless `data:`, tail lines, non-stream JSON and error events | Fetching models only proves the list endpoint works, not that the model is callable; the form verifies drafts with in-place fixes, the chip re-checks the current model quickly; on mobile weak networks verification must not hang or misreport |
| Android card import | Native single-file control on Android/MIUI; browser-import entry for standalone PWA with cross-window refresh | Those environments lack multi-file selection and reliable scripted file-manager activation; a normal tab import is more robust |
| Android IME adaptation | Track `visualViewport`/virtual-keyboard geometry, overlays fallback reservation with auto-revoke, input dropdown to dismiss keyboard | Inconsistent IME reporting caused covered inputs or leftover blank space after dismissal |
| Offline and updates | Local sessions restored first, bundled downloads load in background with retry; Service Worker updates confirmed manually | Fast offline entry to chats; updates must not interrupt editing |
| Reliable Pages deploys | Split build/deploy, unique artifact names, wait for metadata | Reruns sharing a run ID could pick stale artifacts or fail on artifact timing |

## Known limits and notes

- **Frontend-only mode** has no real account system; data lives only in this browser. Switching devices/browsers or clearing site data loses it; export backups separately as described above.
- **Worldbook trigger filtering is not wired up**: every enabled entry enters the context today. Primary/secondary keywords, constant, probability, scan depth, logic, groups, cooldown/delay, recursion, regex/whole-word/case are editable and saved but not used for filtering; insertion uses position, order, and depth only. Enable only what the current scene needs.
- **Regex scripts** work on the display layer and do not rewrite the prompt sent to the model. Only `g`/`i`/`m` flags are kept; `minDepth`/`maxDepth` are not applied; `promptOnly` only excludes a script from display.
- **Context truncation**: the send path does not truncate history by a token limit; long conversations succeed or fail according to the provider's context window. Token stats are estimates.
- **Anthropic**: model names must be entered manually (no model listing). Direct browser access relies on Anthropic's CORS support (the code sends `anthropic-dangerous-direct-browser-access`).
- **Import/export scope**: chat import/export targets only the current conversation; the combined user-data import replaces the current preset/worldbook/regex lists; there is no whole-site one-click backup button.
- **Deleting a character** removes its data and avatar. Export its conversations first if you want to keep them. The confirmation dialog says chats are deleted too, but the current local delete implementation only removes the character and avatar; orphaned sessions are no longer shown in the character list.
- **Interactive HTML cards**: iframes allow scripts and forms so cards work, but content comes from character cards/model replies; only use cards from trusted sources.
- **PWA/offline** only works in production builds; the dev server shows "offline caching unsupported" at the sidebar bottom. The first load still needs the network.

## License

[MIT License](../LICENSE)
