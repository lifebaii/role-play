<template>
  <div
    v-if="state.status === 'success'"
    role="status"
    :class="[
      'flex items-center gap-2 rounded-xl',
      compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2.5 text-sm',
    ]"
    :style="{
      color: 'var(--theme-success)',
      backgroundColor: 'var(--theme-success-bg)',
      border: '1px solid color-mix(in srgb, var(--theme-success) 30%, transparent)',
    }"
  >
    <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
    </svg>
    <span class="min-w-0 break-words">{{ t('model.verifyPassedWithTime', { seconds: formatElapsed(state.elapsedMs) }) }}</span>
  </div>

  <div
    v-else-if="state.status === 'error' && state.error"
    role="alert"
    tabindex="0"
    :class="[
      'flex items-start gap-2 rounded-xl cursor-pointer select-text',
      compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2.5 text-sm',
    ]"
    :style="{
      color: 'var(--theme-danger)',
      backgroundColor: 'var(--theme-danger-bg)',
      border: '1px solid color-mix(in srgb, var(--theme-danger) 30%, transparent)',
    }"
    :title="t('model.copyError')"
    @click="copyError"
    @keydown.enter.prevent="copyError"
    @keydown.space.prevent="copyError"
  >
    <svg class="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
    <div class="flex-1 min-w-0">
      <div :class="['break-words whitespace-pre-wrap overflow-y-auto', compact ? 'max-h-24' : 'max-h-36']">{{ failureMessage }}</div>
      <div class="mt-1 text-[11px] opacity-80">
        <template v-if="showElapsed">
          {{ t('model.verifyFailedWithTime', { seconds: formatElapsed(state.elapsedMs) }) }} ·
        </template>
        {{ copied ? t('common.copied') : t('model.copyError') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from '@/composables/useI18n'
import type { ModelValidationError, ModelValidationState } from '@/composables/useModelValidation'
import { copyTextToClipboard } from '@/utils/clipboard'

const props = withDefaults(defineProps<{
  state: ModelValidationState
  compact?: boolean
}>(), {
  compact: false,
})

const { t } = useI18n()
const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

function formatElapsed(ms?: number): string {
  if (ms === undefined) return '0.0'
  return (ms / 1000).toFixed(1)
}

function describeError(error: ModelValidationError): string {
  switch (error.code) {
    case 'missing_config':
      return t('model.verifyMissingConfig')
    case 'invalid_url':
      return t('model.verifyInvalidUrl')
    case 'unauthorized':
      return t('model.verifyUnauthorized', { status: error.httpStatus || 401, detail: error.message })
    case 'not_found':
      return t('model.verifyNotFound', { detail: error.message })
    case 'rate_limited':
      return t('model.verifyRateLimited', { detail: error.message })
    case 'api_error':
      return t('model.verifyApiError', { status: error.httpStatus || '', detail: error.message })
    case 'empty_response':
      return t('model.verifyEmptyResponse')
    case 'network':
      return t('model.verifyNetworkError', { detail: error.message })
    case 'timeout':
      return t('model.verifyTimeout')
    case 'cancelled':
      return t('model.verifyCancelled')
    case 'unknown':
    default:
      return t('model.verifyUnknownError', { detail: error.message })
  }
}

const failureMessage = computed(() => (
  props.state.error ? describeError(props.state.error) : ''
))

const showElapsed = computed(() => {
  const code = props.state.error?.code
  return props.state.elapsedMs !== undefined &&
    code !== 'missing_config' &&
    code !== 'invalid_url' &&
    code !== 'timeout' &&
    code !== 'cancelled'
})

async function copyError() {
  if (!failureMessage.value) return
  const ok = await copyTextToClipboard(failureMessage.value)
  if (!ok) return
  copied.value = true
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copied.value = false
    copiedTimer = undefined
  }, 2000)
}

onUnmounted(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
})
</script>
