<template>
  <div
    v-if="visible"
    class="fixed inset-0 z-[9999] flex items-end justify-center bg-black/50 p-0 backdrop-blur-xl sm:items-center sm:p-4"
    @click.self="$emit('update:visible', false)"
  >
    <div
      class="chat-card flex w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-theme-border shadow-2xl sm:rounded-3xl"
      style="max-height: min(88vh, calc(var(--vh, 1vh) * 88));"
    >
      <header class="flex items-center justify-between border-b border-theme-border bg-[var(--theme-card-hover)]/60 p-4 sm:p-5">
        <div class="min-w-0">
          <h2 class="truncate text-lg font-bold text-theme-text-primary sm:text-xl">{{ t('chat.sessions.title') }}</h2>
          <p class="mt-1 truncate text-xs text-theme-text-secondary sm:text-sm">
            {{ characterName ? `${characterName} · ` : '' }}{{ t('chat.sessions.subtitle') }}
          </p>
        </div>
        <button
          type="button"
          class="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-theme-text-secondary transition-colors hover:bg-[var(--theme-card-hover)] hover:text-theme-text-primary"
          :aria-label="t('common.close')"
          @click="$emit('update:visible', false)"
        >
          <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </header>

      <div class="flex flex-shrink-0 gap-2 border-b border-theme-border p-3 sm:p-4">
        <button
          type="button"
          class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-secondary)] px-3 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[var(--theme-primary)]/25 transition-all hover:opacity-90 disabled:opacity-50"
          :disabled="busy"
          @click="$emit('create')"
        >
          <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
          </svg>
          {{ t('chat.sessions.newSession') }}
        </button>
        <button
          type="button"
          class="flex flex-1 items-center justify-center gap-2 rounded-xl border border-theme-border px-3 py-2.5 text-sm font-semibold text-theme-text-primary transition-all hover:bg-[var(--theme-card-hover)] disabled:opacity-50"
          :disabled="busy || !currentSessionId || chatStore.isSessionStreaming(currentSessionId)"
          @click="$emit('duplicate', currentSessionId)"
        >
          <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-2M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z" />
          </svg>
          {{ t('chat.sessions.duplicateCurrent') }}
        </button>
      </div>

      <div class="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4" data-scrollable="true" style="-webkit-overflow-scrolling: touch;">
        <div v-if="sessions.length === 0" class="py-10 text-center text-sm text-theme-text-secondary">
          {{ t('chat.sessions.empty') }}
        </div>

        <ul v-else class="space-y-2">
          <li
            v-for="session in sortedSessions"
            :key="session.id"
            class="group rounded-2xl border p-3 transition-all"
            :class="session.id === currentSessionId
              ? 'border-[var(--theme-primary)]/60 bg-[var(--theme-primary)]/10'
              : 'border-theme-border hover:bg-[var(--theme-card-hover)]'"
          >
            <div class="flex items-start gap-3">
              <button
                type="button"
                class="min-w-0 flex-1 text-left"
                :disabled="busy"
                @click="handleSwitch(session)"
              >
                <div class="flex items-center gap-2">
                  <span class="truncate text-sm font-semibold text-theme-text-primary sm:text-base">
                    {{ session.title || t('chat.sessions.untitled') }}
                  </span>
                  <span v-if="chatStore.hasUnreadSession(session.id)" class="h-2 w-2 shrink-0 rounded-full bg-red-500" title="有未读回复">
                    <span class="sr-only">有未读回复</span>
                  </span>
                  <span
                    v-if="session.id === currentSessionId"
                    class="flex-shrink-0 rounded-full bg-[var(--theme-primary)] px-2 py-0.5 text-[10px] font-semibold text-white"
                  >
                    {{ t('chat.sessions.current') }}
                  </span>
                </div>
                <p class="mt-1 line-clamp-2 text-xs text-theme-text-secondary sm:text-sm">
                  {{ session.preview || t('chat.sessions.noPreview') }}
                </p>
                <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-theme-text-secondary">
                  <span v-if="chatStore.isSessionStreaming(session.id)" class="font-medium text-theme-text-accent">{{ t('chat.replying') }}</span>
                  <span>{{ t('chat.sessions.messagesCount', { count: session.messageCount || 0 }) }}</span>
                  <span>{{ t('chat.sessions.updatedAt', { time: formatTime(session.updatedAt) }) }}</span>
                  <span
                    v-if="describeModel(session)"
                    class="flex items-center gap-1 rounded-full bg-[var(--theme-primary)]/10 px-2 py-0.5 font-medium text-[var(--theme-primary)]"
                    :title="t('chat.sessions.model')"
                  >
                    <svg class="h-3 w-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <span class="max-w-[8rem] truncate">{{ describeModel(session) }}</span>
                  </span>
                </p>
              </button>

              <div class="flex flex-shrink-0 items-center gap-1">
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-text-secondary transition-colors hover:bg-[var(--theme-primary)]/10 hover:text-[var(--theme-primary)] disabled:opacity-40"
                  :title="t('chat.sessions.duplicate')"
                  :disabled="busy || chatStore.isSessionStreaming(session.id)"
                  @click="$emit('duplicate', session.id)"
                >
                  <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-2M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z" />
                  </svg>
                </button>
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-text-secondary transition-colors hover:bg-[var(--theme-secondary)]/10 hover:text-[var(--theme-secondary)] disabled:opacity-40"
                  :title="t('chat.sessions.rename')"
                  :disabled="busy"
                  @click="$emit('rename', session.id)"
                >
                  <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7m-1.586-9.586a2 2 0 112.828 2.828L11.828 13.657 8 14l.343-3.828 8.071-8.071z" />
                  </svg>
                </button>
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-lg text-theme-text-secondary transition-colors hover:bg-[var(--theme-danger-bg)] hover:text-[var(--theme-danger)] disabled:opacity-40"
                  :title="t('chat.sessions.delete')"
                  :disabled="busy || chatStore.isSessionStreaming(session.id)"
                  @click="$emit('remove', session.id)"
                >
                  <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            </div>
          </li>
        </ul>
      </div>

      <footer class="flex flex-shrink-0 items-center justify-between border-t border-theme-border p-3 sm:p-4">
        <button
          type="button"
          class="text-xs font-medium text-[var(--theme-danger)] transition-opacity hover:opacity-80 disabled:opacity-40 sm:text-sm"
          :disabled="busy || sessions.some(session => chatStore.isSessionStreaming(session.id))"
          @click="$emit('clearAll')"
        >
          {{ t('chat.sessions.clearAll') }}
        </button>
        <button
          type="button"
          class="rounded-xl bg-[var(--theme-card-hover)] px-5 py-2 text-sm font-medium text-theme-text-primary transition-colors hover:bg-[var(--theme-primary)]/10"
          @click="$emit('update:visible', false)"
        >
          {{ t('common.close') }}
        </button>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/composables/useI18n'
import { useChatStore } from '@/stores/chat'
import type { ChatSessionMeta } from '@/utils/db'

const props = defineProps<{
  visible: boolean
  sessions: ChatSessionMeta[]
  currentSessionId: string
  characterName?: string
  busy?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'create'): void
  (e: 'duplicate', sessionId: string): void
  (e: 'rename', sessionId: string): void
  (e: 'remove', sessionId: string): void
  (e: 'switch', sessionId: string): void
  (e: 'clearAll'): void
}>()

const { t } = useI18n()
const chatStore = useChatStore()

const sortedSessions = computed(() =>
  [...props.sessions].sort((a, b) => b.updatedAt - a.updatedAt)
)

function handleSwitch(session: ChatSessionMeta) {
  if (session.id === props.currentSessionId) {
    emit('update:visible', false)
    return
  }
  emit('switch', session.id)
}

function describeModel(session: ChatSessionMeta): string {
  const binding = session.modelBinding
  if (!binding) return ''
  if (!binding.useCustomModel) return t('chat.sessions.builtinModel')
  return binding.customModel || binding.selectedModel || ''
}

function formatTime(timestamp: number): string {
  if (!timestamp) return '-'
  const date = new Date(timestamp)
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  const pad = (n: number) => String(n).padStart(2, '0')
  if (sameDay) return `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const sameYear = date.getFullYear() === now.getFullYear()
  const monthDay = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return sameYear ? monthDay : `${date.getFullYear()}-${monthDay}`
}
</script>
