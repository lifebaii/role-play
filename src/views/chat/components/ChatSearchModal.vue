<template>
  <div
    v-if="visible"
    class="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 p-0 backdrop-blur-xl sm:items-center sm:p-4"
    @click.self="close"
  >
    <div
      role="dialog"
      aria-modal="true"
      :aria-label="t('chat.search.title')"
      class="chat-card flex w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-theme-border shadow-2xl sm:rounded-3xl"
      style="max-height: min(88vh, calc(var(--vh, 1vh) * 88));"
    >
      <header class="flex flex-shrink-0 items-center justify-between border-b border-theme-border bg-[var(--theme-card-hover)]/60 p-4 sm:p-5">
        <div class="flex min-w-0 items-center gap-2.5">
          <div class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[var(--theme-primary)]/10 text-theme-text-accent">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" stroke-width="2" />
              <path stroke-linecap="round" stroke-width="2" d="m20 20-3.5-3.5" />
            </svg>
          </div>
          <div class="min-w-0">
            <h2 class="truncate text-lg font-bold text-theme-text-primary sm:text-xl">{{ t('chat.search.title') }}</h2>
          </div>
        </div>
        <button
          type="button"
          class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-theme-text-secondary transition-colors hover:bg-[var(--theme-card-hover)] hover:text-theme-text-primary"
          :aria-label="t('common.close')"
          @click="close"
        >
          <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </header>

      <div class="flex-shrink-0 space-y-3 border-b border-theme-border p-3 sm:p-4">
        <div class="relative">
          <svg class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-theme-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
            class="w-full rounded-2xl border-2 border-theme-border py-2.5 pl-9 pr-10 text-base text-theme-text-primary outline-none transition-colors chat-input-field focus:border-[var(--theme-primary)]"
          />
          <button
            v-if="query"
            type="button"
            class="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-theme-text-secondary transition-colors hover:bg-[var(--theme-card-hover)] hover:text-theme-text-primary"
            :aria-label="t('chat.search.clear')"
            @click="clearQuery"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
            :class="scope === 'all'
              ? 'bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] text-white shadow-md shadow-[var(--theme-primary)]/20'
              : 'border border-theme-border text-theme-text-secondary hover:bg-[var(--theme-card-hover)]'"
            @click="scope = 'all'"
          >
            {{ t('chat.search.all') }}
          </button>
          <button
            type="button"
            class="rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            :class="scope === 'current'
              ? 'bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] text-white shadow-md shadow-[var(--theme-primary)]/20'
              : 'border border-theme-border text-theme-text-secondary hover:bg-[var(--theme-card-hover)]'"
            :disabled="!hasCurrent"
            @click="scope = 'current'"
          >
            {{ t('chat.search.current') }}
          </button>
          <span v-if="query.trim() && !loading && !loadError" class="ml-auto text-xs text-theme-text-secondary">
            {{ t('chat.search.resultCount', { count: total }) }}
          </span>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3" data-scrollable="true" style="-webkit-overflow-scrolling: touch;">
        <div v-if="loading" class="flex flex-col items-center justify-center gap-3 py-10 text-sm text-theme-text-secondary" role="status">
          <div class="h-5 w-5 animate-spin rounded-full border-2 border-[var(--theme-primary)] border-t-transparent"></div>
          <span>{{ t('chat.search.reading') }}</span>
        </div>

        <div v-else-if="loadError" class="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-theme-text-secondary">
          <span>{{ t('chat.search.readFailed') }}</span>
          <button
            type="button"
            class="rounded-xl bg-[var(--theme-card-hover)] px-4 py-2 text-sm font-medium text-theme-text-accent transition-colors hover:bg-[var(--theme-primary)]/10"
            @click="retryLoad"
          >
            {{ t('chat.search.retry') }}
          </button>
        </div>

        <div v-else-if="!query.trim()" class="flex flex-col items-center justify-center gap-2.5 px-4 py-12 text-center text-sm text-theme-text-secondary">
          <svg class="h-9 w-9 text-theme-text-secondary/45" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7" stroke-width="1.5" />
            <path stroke-linecap="round" stroke-width="1.5" d="m20 20-3.5-3.5" />
          </svg>
          <span>{{ t('chat.search.hint') }}</span>
        </div>

        <div v-else-if="results.length === 0" class="px-4 py-12 text-center text-sm text-theme-text-secondary">
          {{ t('chat.search.empty', { query: query.trim() }) }}
        </div>

        <template v-else>
          <p v-if="truncated" class="px-2 pb-2 text-xs text-theme-text-secondary">
            {{ t('chat.search.truncated', { count: results.length }) }}
          </p>
          <ul class="space-y-2">
            <li v-for="result in results" :key="result.key">
              <button
                type="button"
                class="w-full rounded-2xl border border-theme-border p-3 text-left transition-colors hover:bg-[var(--theme-card-hover)] active:scale-[0.99]"
                @click="pick(result)"
              >
                <div class="flex min-w-0 items-center gap-1.5">
                  <span class="truncate text-xs font-semibold text-theme-text-accent">{{ result.characterName }}</span>
                  <span class="flex-shrink-0 text-theme-text-secondary/50">·</span>
                  <span class="min-w-0 flex-1 truncate text-xs text-theme-text-secondary">{{ result.sessionTitle || t('chat.sessions.untitled') }}</span>
                  <span v-if="result.role === 'user'" class="flex-shrink-0 rounded-full bg-[var(--theme-primary)]/10 px-2 py-0.5 text-[10px] font-semibold text-theme-text-accent">
                    {{ t('chat.search.me') }}
                  </span>
                </div>
                <p class="mt-1.5 line-clamp-3 break-words text-sm leading-relaxed text-theme-text-primary">{{ result.before }}<mark class="rounded bg-[var(--theme-primary)]/20 px-0.5 font-semibold text-theme-text-primary">{{ result.match }}</mark>{{ result.after }}</p>
              </button>
            </li>
          </ul>
        </template>
      </div>
    </div>
  </div>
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
let loadToken = 0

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
    return
  }
  query.value = ''
  scope.value = 'all'
  sessions.value = []
  loadError.value = false
  void loadSessions()
  await nextTick()
  inputRef.value?.focus()
})

function close() {
  emit('update:visible', false)
}

function clearQuery() {
  query.value = ''
  inputRef.value?.focus()
}

function pick(result: ChatSearchResult) {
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
})
onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
  loadToken++
})
</script>
