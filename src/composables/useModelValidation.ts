import { onScopeDispose, ref } from 'vue'
import type { CustomModelConfig } from '@/types'
import { verifyModel, type ModelTestErrorCode } from '@/utils/llmClient'

export interface ModelValidationError {
  code: ModelTestErrorCode
  message: string
  httpStatus?: number
}

export interface ModelValidationState {
  status: 'idle' | 'testing' | 'success' | 'error'
  elapsedMs?: number
  error?: ModelValidationError
}

/**
 * 管理某一处“验证模型”的临时状态与请求生命周期：
 * 再次验证、重置或组件销毁时自动中止上一次请求，过期结果不会覆盖新状态。
 */
export function useModelValidation() {
  const validation = ref<ModelValidationState>({ status: 'idle' })
  let controller: AbortController | null = null
  let runId = 0

  function reset() {
    runId += 1
    if (controller) {
      controller.abort()
      controller = null
    }
    validation.value = { status: 'idle' }
  }

  async function validate(config: CustomModelConfig | null | undefined) {
    reset()
    if (!config) {
      validation.value = { status: 'error', error: { code: 'missing_config', message: '' } }
      return
    }
    const currentRun = runId
    controller = new AbortController()
    validation.value = { status: 'testing' }
    const result = await verifyModel(config, controller.signal)
    if (currentRun !== runId) return
    controller = null
    if (result.status === 'ok') {
      validation.value = { status: 'success', elapsedMs: result.elapsedMs }
    } else {
      validation.value = {
        status: 'error',
        elapsedMs: result.elapsedMs,
        error: {
          code: result.code === 'ok' ? 'unknown' : result.code,
          message: result.message,
          httpStatus: result.httpStatus,
        },
      }
    }
  }

  onScopeDispose(reset)

  return { validation, validate, reset }
}
