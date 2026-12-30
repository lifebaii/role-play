<template>
  <div ref="rootRef" class="model-picker-chip relative flex-shrink-0">
    <button
      type="button"
      :disabled="disabled"
      :title="currentModel ? `${t('chat.selectModel')}: ${currentModel}` : t('chat.selectModel')"
      class="chat-btn flex items-center gap-1.5 h-11 sm:h-[52px] px-1.5 sm:px-2 rounded-2xl max-w-[38vw] sm:max-w-[11rem] transition-all duration-200"
      :aria-expanded="isOpen"
      @click.stop="toggle"
    >
      <svg class="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 5h10a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2zM9 9h6v6H9V9z" />
      </svg>
      <span
        v-if="currentModel"
        class="hidden sm:inline truncate text-xs font-medium leading-none"
      >{{ currentModel }}</span>
      <span
        v-else
        class="hidden sm:inline truncate text-xs leading-none"
      >{{ t('chat.selectModel') }}</span>
      <svg
        :class="['w-3 h-3 flex-shrink-0 opacity-60 transition-transform duration-200', isOpen ? 'rotate-180' : '']"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7" />
      </svg>
    </button>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-1"
    >
      <div
        v-if="isOpen"
        class="model-picker-popover absolute bottom-full left-0 mb-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-theme-border shadow-xl shadow-[var(--theme-shadow)] z-50 overflow-hidden flex flex-col"
      >
        <!-- 浮层顶部：当前模型（窄屏时胶囊只显示图标，模型名在这里显示） -->
        <div class="px-3 py-2 border-b border-theme-border/70 flex-shrink-0">
          <div class="text-[10px] font-semibold uppercase tracking-wider text-theme-text-secondary mb-0.5">
            {{ t('chat.selectModel') }}
          </div>
          <div class="flex items-start gap-2">
            <div class="flex-1 min-w-0">
              <div class="text-sm font-semibold text-theme-text-primary truncate">
                {{ currentModel || '—' }}
              </div>
              <div v-if="activeConfigName" class="text-[10px] text-theme-text-secondary truncate mt-0.5">
                {{ activeConfigName }}
              </div>
            </div>
            <button
              v-if="activeConfigId"
              type="button"
              @click.stop="verifyCurrent"
              :disabled="disabled || validation.status === 'testing' || !currentModel"
              class="flex-shrink-0 min-h-8 px-2.5 rounded-lg text-[11px] font-semibold border border-[var(--theme-primary)] text-theme-text-accent bg-transparent hover:bg-[var(--theme-primary)]/10 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1"
            >
              <svg v-if="validation.status === 'testing'" class="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"/>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
              </svg>
              <span>{{ validation.status === 'testing' ? t('model.verifyingModel') : t('model.verifyModel') }}</span>
            </button>
          </div>
          <div v-if="validation.status !== 'idle'" class="mt-2">
            <ModelValidationStatus :state="validation" compact />
          </div>
        </div>

        <!-- 模型列表 -->
        <div class="flex-1 overflow-y-auto overscroll-contain py-1 max-h-56">
          <template v-if="modelOptions.length > 0">
            <button
              v-for="option in modelOptions"
              :key="`${option.configId}:${option.value}`"
              type="button"
              class="w-full px-3 py-2 text-left flex items-center gap-2 transition-colors hover:bg-[var(--theme-card-hover)]"
              @click.stop="pick(option)"
            >
              <span class="flex-1 min-w-0 truncate text-xs text-theme-text-primary">{{ option.label }}</span>
              <span
                v-if="option.configName"
                class="flex-shrink-0 max-w-[45%] truncate text-[10px] text-theme-text-secondary/70"
                :title="option.configName"
              >{{ option.configName }}</span>
              <svg
                v-if="isCurrent(option)"
                class="w-3.5 h-3.5 flex-shrink-0 text-theme-text-accent"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
              </svg>
              <span v-else class="w-3.5 flex-shrink-0"></span>
            </button>
          </template>
          <div v-else class="px-3 py-6 text-center text-xs text-theme-text-secondary">
            {{ t('model.noModels') }}
          </div>
        </div>

        <!-- 底部：进入完整配置管理 -->
        <div class="border-t border-theme-border/70 flex-shrink-0">
          <button
            type="button"
            class="w-full px-3 py-2.5 flex items-center justify-center gap-1.5 text-xs font-medium text-theme-text-accent hover:bg-[var(--theme-card-hover)] transition-colors"
            @click.stop="openManage"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            {{ t('chat.manageConfig') }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from '@/composables/useI18n'
import { useModelConfigStore } from '@/stores/modelConfig'
import { useModelValidation } from '@/composables/useModelValidation'
import ModelValidationStatus from './ModelValidationStatus.vue'

export interface ModelPickerOption {
  value: string
  label: string
  configId: string
  configName: string
}

const props = withDefaults(defineProps<{
  currentModel?: string
  modelOptions?: ModelPickerOption[]
  activeConfigId?: string
  activeConfigName?: string
  disabled?: boolean
  currentConfig?: {
    provider: string
    api_url: string
    api_key: string
    default_model: string
  } | null
}>(), {
  currentModel: '',
  modelOptions: () => [],
  activeConfigId: '',
  activeConfigName: '',
  disabled: false,
  currentConfig: null,
})

const emit = defineEmits<{
  (e: 'select', option: ModelPickerOption): void
  (e: 'manage'): void
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const modelConfigStore = useModelConfigStore()
const verification = useModelValidation()
const validation = verification.validation

async function verifyCurrent() {
  if (!props.activeConfigId) return
  const config = props.currentConfig || (() => {
    const stored = modelConfigStore.configs.find(item => item.id === props.activeConfigId)
    return stored
      ? {
          provider: stored.provider,
          api_url: stored.api_url,
          api_key: stored.api_key,
          default_model: props.currentModel || stored.default_model,
        }
      : null
  })()
  await verification.validate(config)
}

// 切换会话、换模型、打开/关闭弹层，或弹层依赖的配置发生变化时丢弃旧验证结果
watch(() => [props.currentModel, props.activeConfigId], () => {
  if (!isOpen.value) verification.reset()
})
watch(() => props.currentConfig, (config, oldConfig) => {
  if (
    config?.provider !== oldConfig?.provider ||
    config?.api_url !== oldConfig?.api_url ||
    config?.api_key !== oldConfig?.api_key ||
    (config?.default_model || '') !== (oldConfig?.default_model || '')
  ) verification.reset()
})
watch(() => modelConfigStore.configs.length, (length, oldLength) => {
  if (length < oldLength) verification.reset()
})
watch(isOpen, (open) => {
  if (!open) verification.reset()
})

function isCurrent(option: ModelPickerOption) {
  return option.value === props.currentModel && option.configId === props.activeConfigId
}

function toggle() {
  if (props.disabled) return
  isOpen.value = !isOpen.value
  if (!isOpen.value) verification.reset()
}

function close() {
  isOpen.value = false
  verification.reset()
}

function pick(option: ModelPickerOption) {
  verification.reset()
  emit('select', option)
  isOpen.value = false
}

function openManage() {
  isOpen.value = false
  emit('manage')
}

function handleDocumentPointerDown(event: MouseEvent | TouchEvent) {
  if (!isOpen.value) return
  const target = event.target as Node | null
  if (target && rootRef.value && !rootRef.value.contains(target)) {
    close()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOpen.value) {
    event.stopPropagation()
    close()
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleDocumentPointerDown)
  document.addEventListener('touchstart', handleDocumentPointerDown, { passive: true })
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleDocumentPointerDown)
  document.removeEventListener('touchstart', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleKeydown)
})

defineExpose({ close })
</script>

<style scoped>
.model-picker-popover {
  background: var(--theme-menu-bg);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
}
</style>
