<template>
  <Transition name="search-page">
    <div
      v-if="visible"
      class="fixed left-0 right-0 z-[9999] flex justify-center overflow-hidden sm:items-center sm:justify-center sm:bg-black/40 sm:p-4 sm:backdrop-blur-sm"
      :style="overlayStyle"
      @click.self="close"
    >
      <div
        role="dialog"
        aria-modal="true"
        :aria-label="t('chat.search.title')"
        class="flex h-full w-full flex-col overflow-hidden bg-[var(--theme-bg-start)] sm:h-auto sm:max-h-[86vh] sm:max-w-2xl sm:rounded-3xl sm:border sm:border-theme-border sm:bg-[var(--theme-card-bg)] sm:shadow-2xl"
      >
        <header class="flex-shrink-0" :style="{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.35rem)' }">
          <div class="flex items-center gap-1 px-2.5 pb-1 sm:gap-1.5 sm:px-5 sm:pb-0 sm:pt-3">
            <button
              type="button"
              class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-theme-text-primary transition-colors hover:bg-[var(--theme-card-bg)] active:scale-95"
              :aria-label="t('common.close')"
              @click="close"
            >
              <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h2 class="min-w-0 truncate text-lg font-bold text-theme-text-primary sm:text-xl">{{ t('chat.search.title') }}</h2>
            <span class="ml-auto inline-flex flex-shrink-0 items-center rounded-full border border-theme-border bg-[var(--theme-card-bg)]/70 px-2.5 py-1 text-[11px] font-medium text-theme-text-secondary">
              {{ t('chat.search.localTag') }}
            </span>
          </div>
        </header>

        <div class="flex-shrink-0 px-4 pb-2 pt-2 sm:px-5 sm:pt-3">
          <div class="relative">
            <svg class="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-theme-text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" stroke-width="2" />
              <path stroke-linecap="round" stroke-width="2" d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              enterkeyhint="search"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              :placeholder="t('chat.search.placeholder')"
              :aria-label="t('chat.search.placeholder')"
              class="chat-search-input w-full rounded-2xl border border-theme-border bg-[var(--theme-card-bg)] py-3 pl-11 pr-11 text-base text-theme-text-primary shadow-lg shadow-[var(--theme-shadow-light)] outline-none transition-all placeholder:text-theme-text-secondary/55"
              @keydown.enter.prevent="handleEnter"
            />
            <button
              v-if="query"
              type="button"
              class="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--theme-card-hover)] text-theme-text-secondary transition-colors hover:text-theme-text-primary active:scale-95"
              :aria-label="t('chat.search.clear')"
              @mousedown.prevent
              @click="clearQuery"
            >
              <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div class="flex flex-shrink-0 items-center gap-2 px-4 pb-3 sm:px-5">
          <div class="inline-flex items-center rounded-full border border-theme-border bg-[var(--theme-card-bg)]/70 p-1">
            <button
              type="button"
              class="rounded-full px-3 py-1.5 text-xs font-semibold transition-all"
              :class="scope === 'all'
                ? 'bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] text-white shadow-sm'
                : 'text-theme-text-secondary hover:text-theme-text-primary'"
              @click="scope = 'all'"
            >
              {{ t('chat.search.all') }}
            </button>
            <button
              type="button"
              class="rounded-full px-3 py-1.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40"
              :class="scope === 'current'
                ? 'bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] text-white shadow-sm'
                : 'text-theme-text-secondary hover:text-theme-text-primary'"
              :disabled="!hasCurrent"
              @click="scope = 'current'"
            >
              {{ t('chat.search.current') }}
            </button>
          </div>
          <span v-if="query.trim() && !loading && !loadError" class="ml-auto text-xs text-theme-text-secondary">
            {{ t('chat.search.resultCount', { count: total }) }}
          </span>
        </div>

        <div
          class="flex-1 overflow-y-auto overscroll-contain px-3 pb-6 pt-1 sm:px-4 sm:pb-4"
          data-scrollable="true"
          style="-webkit-overflow-scrolling: touch; padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 1.5rem);"
        >
          <div v-if="loading" class="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 py-10 text-sm text-theme-text-secondary" role="status">
            <div class="h-5 w-5 animate-spin rounded-full border-2 border-[var(--theme-primary)] border-t-transparent"></div>
            <span>{{ t('chat.search.reading') }}</span>
          </div>

          <div v-else-if="loadError" class="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 px-4 py-10 text-center text-sm text-theme-text-secondary">
            <span>{{ t('chat.search.readFailed') }}</span>
            <button
              type="button"
              class="rounded-xl bg-[var(--theme-card-bg)] px-4 py-2 text-sm font-medium text-theme-text-accent shadow-sm transition-colors hover:bg-[var(--theme-primary)]/10"
              @click="retryLoad"
            >
              {{ t('chat.search.retry') }}
            </button>
          </div>

          <div v-else-if="!query.trim()" class="flex h-full min-h-[300px] flex-col items-center justify-center px-5 py-8 text-center">
            <div class="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--theme-primary)]/10 text-theme-text-accent">
              <svg class="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" stroke-width="1.8" />
                <path stroke-linecap="round" stroke-width="1.8" d="m20 20-3.5-3.5" />
              </svg>
            </div>
            <p class="mt-4 max-w-sm text-sm leading-relaxed text-theme-text-secondary">{{ t('chat.search.hint') }}</p>

            <div v-if="recentSearches.length > 0" class="mt-7 w-full max-w-md">
              <div class="mb-2.5 flex items-center justify-between px-1">
                <span class="text-xs font-semibold tracking-wide text-theme-text-secondary">{{ t('chat.search.recent') }}</span>
                <button
                  type="button"
                  class="rounded-lg px-2 py-1 text-xs font-medium text-theme-text-accent transition-colors hover:bg-[var(--theme-primary)]/10"
                  @click="clearHistory"
                >
                  {{ t('chat.search.clearHistory') }}
                </button>
              </div>
              <div class="flex flex-wrap justify-center gap-2">
                <button
                  v-for="term in recentSearches"
                  :key="term"
                  type="button"
                  class="max-w-full truncate rounded-full border border-theme-border bg-[var(--theme-card-bg)]/80 px-3 py-1.5 text-xs text-theme-text-primary shadow-sm transition-all hover:border-[var(--theme-primary)]/40 active:scale-95"
                  @click="applyRecent(term)"
                >
                  {{ term }}
                </button>
              </div>
            </div>
          </div>

          <div v-else-if="results.length === 0" class="flex h-full min-h-[280px] flex-col items-center justify-center px-4 py-12 text-center">
            <div class="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--theme-primary)]/10 text-theme-text-secondary/70">
              <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" stroke-width="1.8" />
                <path stroke-linecap="round" stroke-width="1.8" d="m20 20-3.5-3.5" />
              </svg>
            </div>
            <p class="mt-3 max-w-sm break-words text-sm leading-relaxed text-theme-text-secondary">{{ t('chat.search.empty', { query: query.trim() }) }}</p>
          </div>

          <template v-else>
            <p v-if="truncated" class="px-1 pb-2 text-xs text-theme-text-secondary">
              {{ t('chat.search.truncated', { count: results.length }) }}
            </p>
            <ul class="space-y-2.5">
              <li v-for="result in results" :key="result.key">
                <button
                  type="button"
                  class="w-full rounded-2xl border border-theme-border/80 bg-[var(--theme-card-bg)] px-3.5 py-3 text-left shadow-sm transition-all hover:border-[var(--theme-primary)]/30 hover:shadow-md active:scale-[0.99]"
                  @click="pick(result)"
                >
                  <div class="flex min-w-0 items-center gap-1.5">
                    <span class="truncate text-xs font-bold text-theme-text-accent">{{ result.characterName }}</span>
                    <span class="flex-shrink-0 text-theme-text-secondary/40">·</span>
                    <span class="min-w-0 flex-1 truncate text-xs text-theme-text-secondary">{{ result.sessionTitle || t('chat.sessions.untitled') }}</span>
                    <span v-if="result.role === 'user'" class="flex-shrink-0 rounded-full bg-[var(--theme-primary)]/10 px-2 py-0.5 text-[10px] font-semibold text-theme-text-accent">
                      {{ t('chat.search.me') }}
                    </span>
                  </div>
                  <p class="mt-1.5 line-clamp-3 break-words text-sm leading-relaxed text-theme-text-primary">{{ result.before }}<mark class="search-highlight">{{ result.match }}</mark>{{ result.after }}</p>
                </button>
              </li>
            </ul>
          </template>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from '@/composables/useI18n'
import {
  loadSearchSessions,
  searchLoadedSessions,
  type ChatSearchResult,
  type LoadedSearchSession,
  type SearchCharacter,
} from '@/utils/chatSearch'

const props = defineProps<{
  visible: boolean
  characters: SearchCharacter[]
  currentCharacterId?: string
  currentSessionId?: string
  userName?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'select', result: ChatSearchResult): void
}>()

const { t } = useI18n()
const query = ref('')
const scope = ref<'all' | 'current'>('all')
const loading = ref(false)
const loadError = ref(false)
const sessions = ref<LoadedSearchSession[]>([])
const inputRef = ref<HTMLInputElement | null>(null)
const recentSearches = ref<string[]>([])
const viewportHeight = ref(0)
const viewportTop = ref(0)
const historyKey = 'role_play_chat_search_history'
let loadToken = 0
let viewportTimer: number | undefined

// 直接跟踪可视视口，而不是沿用聊天页的键盘高度兜底变量。
// 输入法收起后立即恢复整屏高度，不会留下空白直到再次点击。
const overlayStyle = computed(() => ({
  top: `${viewportTop.value}px`,
  height: `${viewportHeight.value}px`,
}))

function syncViewport() {
  const viewport = window.visualViewport
  const layoutHeight = Math.min(window.innerHeight || 0, document.documentElement.clientHeight || window.innerHeight || 0)
  const height = viewport?.height || layoutHeight || 500
  viewportHeight.value = Math.round(Math.max(160, Math.min(height, layoutHeight || height)))
  viewportTop.value = Math.round(Math.max(0, viewport?.offsetTop || 0))
}

function startViewportSync() {
  syncViewport()
  if (viewportTimer !== undefined) window.clearInterval(viewportTimer)
  viewportTimer = window.setInterval(syncViewport, 120)
}

function stopViewportSync() {
  if (viewportTimer !== undefined) {
    window.clearInterval(viewportTimer)
    viewportTimer = undefined
  }
}

const hasCurrent = computed(() => !!props.currentCharacterId && !!props.currentSessionId)
const searchOutput = computed(() => searchLoadedSessions(sessions.value, query.value, {
  scope: scope.value,
  currentCharacterId: props.currentCharacterId,
  currentSessionId: props.currentSessionId,
  limit: 120,
}))
const results = computed(() => searchOutput.value.results)
const total = computed(() => searchOutput.value.total)
const truncated = computed(() => searchOutput.value.truncated)

function loadHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(historyKey) || '[]')
    recentSearches.value = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && !!item.trim()).slice(0, 6)
      : []
  } catch {
    recentSearches.value = []
  }
}

function rememberSearch(term: string) {
  const value = term.trim()
  if (!value) return
  recentSearches.value = [value, ...recentSearches.value.filter(item => item !== value)].slice(0, 6)
  try {
    localStorage.setItem(historyKey, JSON.stringify(recentSearches.value))
  } catch {
    // 本地存储不可用时只保留当前会话内的记录
  }
}

function clearHistory() {
  recentSearches.value = []
  try {
    localStorage.removeItem(historyKey)
  } catch {
    // 忽略存储不可用
  }
}

function applyRecent(term: string) {
  query.value = term
}

async function loadSessions() {
  const token = ++loadToken
  loading.value = true
  loadError.value = false
  try {
    const loaded = await loadSearchSessions(props.characters, props.userName || '')
    if (token !== loadToken) return
    sessions.value = loaded
  } catch (error) {
    console.error('Failed to load chats for search:', error)
    if (token !== loadToken) return
    sessions.value = []
    loadError.value = true
  } finally {
    if (token === loadToken) loading.value = false
  }
}

function retryLoad() {
  void loadSessions()
}

watch(() => props.visible, async (visible) => {
  if (!visible) {
    loadToken++
    stopViewportSync()
    return
  }
  query.value = ''
  scope.value = 'all'
  sessions.value = []
  loadError.value = false
  loadHistory()
  void loadSessions()
  startViewportSync()
  await nextTick()
  inputRef.value?.focus()
})

function close() {
  inputRef.value?.blur()
  emit('update:visible', false)
}

function clearQuery() {
  query.value = ''
  inputRef.value?.focus()
}

function handleEnter() {
  if (query.value.trim() && results.value.length > 0) rememberSearch(query.value)
  inputRef.value?.blur()
}

function pick(result: ChatSearchResult) {
  rememberSearch(query.value)
  inputRef.value?.blur()
  emit('select', result)
}

function handleKeydown(event: KeyboardEvent) {
  if (props.visible && event.key === 'Escape') {
    event.stopPropagation()
    close()
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', syncViewport)
  window.addEventListener('orientationchange', syncViewport)
  window.visualViewport?.addEventListener('resize', syncViewport)
  window.visualViewport?.addEventListener('scroll', syncViewport)
})
onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('resize', syncViewport)
  window.removeEventListener('orientationchange', syncViewport)
  window.visualViewport?.removeEventListener('resize', syncViewport)
  window.visualViewport?.removeEventListener('scroll', syncViewport)
  stopViewportSync()
  loadToken++
})
</script>

<style scoped>
.chat-search-input:focus {
  border-color: var(--theme-primary);
  box-shadow: 0 0 0 4px rgba(18, 172, 153, 0.14), 0 8px 24px var(--theme-shadow-light);
}
.search-page-enter-active,
.search-page-leave-active {
  transition: opacity 180ms ease, transform 180ms ease;
}
.search-page-enter-from,
.search-page-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
.search-highlight {
  background: rgba(250, 204, 21, 0.36);
  color: inherit;
  font-weight: 600;
  padding: 0 0.12em;
  border-radius: 0.25em;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
</style>
