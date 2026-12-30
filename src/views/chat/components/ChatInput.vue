<template>
  <div class="absolute bottom-0 w-full z-20 p-2 sm:p-4 chat-input-area">
    <div class="max-w-4xl mx-auto">
      <form @submit.prevent="handleSubmit" class="flex items-center gap-1.5 sm:gap-3">
        <ModelPickerChip
          v-if="!isStreaming"
          :current-model="currentModel"
          :model-options="modelOptions"
          :active-config-id="activeConfigId"
          :active-config-name="activeConfigName"
          :current-config="currentConfig"
          @select="$emit('selectModel', $event)"
          @manage="$emit('manageModel')"
        />
        <div class="relative flex-1 min-w-0">
          <input
            v-model="inputText"
            type="text"
            autocomplete="off"
            enterkeyhint="send"
            :aria-label="t('chat.inputPlaceholder')"
            class="w-full min-w-0 text-base px-3 py-2 sm:px-5 sm:py-3 rounded-2xl border-2 chat-input-field shadow-lg transition-all duration-200"
            :class="{ 'has-text': inputText }"
            :disabled="isStreaming"
            :style="{ visibility: isStreaming ? 'hidden' : 'visible' }"
            @focus="$emit('focus')"
          />
          <button
            v-if="!isStreaming"
            type="button"
            data-dismiss-chat-keyboard
            :aria-label="t('chat.hide')"
            class="absolute right-0 top-0 h-full w-11 items-center justify-center text-theme-text-primary"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
        <button
          v-if="showSuggestionButton && !isStreaming"
          type="button"
          @click="handleSuggestionButtonClick"
          class="rounded-2xl flex-shrink-0 font-semibold flex items-center justify-center gap-2 transition-all duration-200 btn-fixed"
          :class="isGeneratingSuggestions ? 'chat-btn-stop' : (suggestions.length > 0 ? 'chat-btn-success' : 'chat-btn')"
          :aria-label="isGeneratingSuggestions ? t('chat.stop') : t('chat.suggestions')"
          :aria-expanded="showSuggestions"
          :title="getSuggestionButtonTitle"
        >
          <div v-if="isGeneratingSuggestions" class="w-5 h-5 flex items-center justify-center">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 6h12v12H6z"/>
            </svg>
          </div>
          <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
          </svg>
        </button>

        <button
          v-if="showQuickSwitchButton"
          type="button"
          data-quick-switch
          @click="$emit('quickSwitch')"
          :disabled="quickSwitchDisabled"
          :aria-label="quickSwitchLabel || t('chat.quickSwitch')"
          :title="quickSwitchLabel || t('chat.quickSwitch')"
          class="chat-btn rounded-2xl flex-shrink-0 font-semibold relative flex items-center justify-center transition-all duration-200 btn-fixed"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 7h13l-3-3m3 3-3 3M20 17H7l3-3m-3 3 3 3" />
          </svg>
          <span
            v-if="quickSwitchUnread || quickSwitchReplying"
            class="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-white/80 dark:border-black/40"
            :class="quickSwitchUnread ? 'bg-red-500' : 'bg-[var(--theme-success)] animate-pulse'"
            aria-hidden="true"
          ></span>
        </button>

        <button
          v-if="isStreaming"
          type="button"
          @click="$emit('stop')"
          :aria-label="t('chat.stop')"
          class="chat-btn chat-btn-stop rounded-2xl flex-shrink-0 font-semibold transition-all duration-200 transform hover:-translate-y-0.5 flex items-center justify-center btn-fixed"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 6h12v12H6z"/>
          </svg>
        </button>
        <template v-else>
          <button
            v-if="!inputText.trim()"
            type="button"
            class="chat-btn rounded-2xl flex-shrink-0 font-semibold text-sm px-2 h-11 sm:h-[52px] min-w-11"
            :disabled="isGeneratingSuggestions"
            @click="handleContinue"
          >{{ t('chat.continue') }}</button>
          <button
            v-else
            type="submit"
            :aria-label="t('chat.sendMessage')"
            class="chat-btn rounded-2xl flex-shrink-0 font-semibold transition-all duration-200 transform hover:-translate-y-0.5 disabled:opacity-50 flex items-center justify-center btn-fixed"
            :disabled="!inputText.trim() || isGeneratingSuggestions"
          >
            <svg class="w-5 h-5" style="transform: rotate(90deg)" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
            </svg>
          </button>
        </template>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from '@/composables/useI18n'
import ModelPickerChip, { type ModelPickerOption } from './ModelPickerChip.vue'

const props = withDefaults(defineProps<{
  isStreaming: boolean
  showSuggestions: boolean
  suggestions: string[]
  isGeneratingSuggestions: boolean
  showSuggestionButton: boolean
  showQuickSwitchButton?: boolean
  currentModel?: string
  modelOptions?: ModelPickerOption[]
  activeConfigId?: string
  activeConfigName?: string
  currentConfig?: {
    provider: string
    api_url: string
    api_key: string
    default_model: string
  } | null
  quickSwitchLabel?: string
  quickSwitchDisabled?: boolean
  quickSwitchUnread?: boolean
  quickSwitchReplying?: boolean
}>(), {
  currentModel: '',
  showQuickSwitchButton: true,
  modelOptions: () => [],
  activeConfigId: '',
  activeConfigName: '',
  currentConfig: null,
  quickSwitchLabel: '',
  quickSwitchDisabled: false,
  quickSwitchUnread: false,
  quickSwitchReplying: false,
})

const emit = defineEmits<{
  (e: 'focus'): void
  (e: 'submit', text: string, clearInput: () => void): void
  (e: 'stop'): void
  (e: 'fetchSuggestions'): void
  (e: 'cancelSuggestions'): void
  (e: 'toggleSuggestions'): void
  (e: 'refreshSuggestions'): void
  (e: 'sendSuggestion', suggestion: string): void
  (e: 'selectModel', option: ModelPickerOption): void
  (e: 'manageModel'): void
  (e: 'quickSwitch'): void
}>()

const inputText = ref('')
const { t } = useI18n()

function handleContinue() {
  if (inputText.value.trim() || props.isStreaming || props.isGeneratingSuggestions) return
  emit('submit', t('chat.continue'), () => { inputText.value = '' })
}

function handleSubmit() {
  if (!inputText.value.trim() || props.isStreaming || props.isGeneratingSuggestions) return
  emit('submit', inputText.value, () => {
    inputText.value = ''
  })
}

function handleSuggestionButtonClick() {
  if (props.isGeneratingSuggestions) {
    emit('cancelSuggestions')
  } else {
    emit('toggleSuggestions')
  }
}

const getSuggestionButtonTitle = computed(() => {
  if (props.isGeneratingSuggestions) {
    return t('chat.stop')
  } else if (props.showSuggestions) {
    return t('chat.hide')
  } else {
    return t('chat.show')
  }
})
</script>

<style scoped>
[data-dismiss-chat-keyboard] {
  display: none;
}

html[data-chat-keyboard-fallback] [data-dismiss-chat-keyboard] {
  display: flex;
}

html[data-chat-keyboard-fallback] .chat-input-field {
  padding-right: 2.75rem;
}

.chat-input-area {
  padding-bottom: calc(var(--safe-area-inset-bottom) + 0.5rem);
}

/* 键盘已经盖住系统导航区，不重复留出底部安全区。 */
html[data-chat-keyboard-open] .chat-input-area,
html[data-chat-keyboard-fallback] .chat-input-area {
  padding-bottom: 0.5rem;
}

.btn-fixed {
  width: 44px;
  height: 44px;
}

@media (min-width: 640px) {
  .btn-fixed {
    width: 52px;
    height: 52px;
  }
}

:deep(.chat-btn) {
  background: transparent;
  color: var(--theme-primary);
  backdrop-filter: blur(15px);
  -webkit-backdrop-filter: blur(15px);
  border: 2px solid var(--theme-primary);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

:deep(.chat-btn:hover:not(:disabled)) {
  color: var(--theme-primary-dark);
  border-color: var(--theme-primary-dark);
}

:deep(.chat-btn:disabled) {
  opacity: 0.5;
  cursor: not-allowed;
}

.chat-btn-success {
  color: var(--theme-success);
  border-color: var(--theme-success);
}

.chat-btn-success:hover:not(:disabled) {
  color: var(--theme-success-light);
  border-color: var(--theme-success-light);
}

.chat-btn-stop {
  background: transparent;
  color: var(--theme-danger);
  backdrop-filter: blur(15px);
  -webkit-backdrop-filter: blur(15px);
  border: 2px solid var(--theme-danger);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.chat-btn-stop:hover {
  color: var(--theme-danger-light);
  border-color: var(--theme-danger-light);
}
</style>
