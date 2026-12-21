import { computed, reactive, ref, type ComputedRef } from 'vue'
import { chat } from '@/utils/llmClient'
import { v1Api } from '@/api'
import { i18n } from '@/locales'
import type { Character, CustomModelConfig, Message } from '@/types'
import type { buildContext } from '@/utils/contextBuilder'

export interface ReplyTarget {
  character: Character
  sessionId: string
  custom: CustomModelConfig | null
  builtin: string
}

export const sessionKey = (characterId: string, sessionId: string) => JSON.stringify([characterId, sessionId])
export const suggestionButtonKey = 'role_play_show_suggestion_button'

interface State {
  items: string[]
  visible: boolean
  snapshot: string
  controller?: AbortController
  started: number
}

export function useSessionSuggestions(currentKey: ComputedRef<string>) {
  const states = reactive(new Map<string, State>())
  function stateFor(key: string) {
    if (!states.has(key)) states.set(key, { items: [], visible: false, snapshot: '', started: 0 })
    return states.get(key)!
  }
  const active = computed(() => stateFor(currentKey.value))
  const suggestions = computed({ get: () => active.value.items, set: (items: string[]) => { active.value.items = items } })
  const showSuggestions = computed({ get: () => active.value.visible, set: (v: boolean) => { active.value.visible = v } })
  const lastSuggestionsMessagesSnapshot = computed({ get: () => active.value.snapshot, set: (v: string) => { active.value.snapshot = v } })
  const isGeneratingSuggestions = computed(() => !!active.value.controller)
  const pending = computed(() => [...states.values()].some(s => s.controller))
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  const suggestionsWaitTime = computed(() => active.value.controller ? (Math.max(0, now.value - active.value.started) / 1000).toFixed(1) : '0.0')
  function stopIfIdle() {
    if (!pending.value) {
      clearInterval(timer)
      timer = undefined
    }
  }
  function cancel(key: string) {
    const state = states.get(key)
    if (!state) return
    state.controller?.abort()
    state.controller = undefined
    state.visible = false
    stopIfIdle()
  }
  function discard(key: string) {
    cancel(key)
    states.delete(key)
  }
  function discardAll(characterId?: string) {
    for (const key of states.keys()) {
      if (!characterId || JSON.parse(key)[0] === characterId) discard(key)
    }
  }

  async function generate(target: ReplyTarget, history: Message[], contextFor: () => Promise<Awaited<ReturnType<typeof buildContext>>>, force: boolean) {
    const key = sessionKey(target.character.id, target.sessionId)
    const state = stateFor(key)
    const snapshot = JSON.stringify(history.slice(-6).map(m => [m.id, m.content]))
    if (!force && state.items.length && state.snapshot === snapshot) {
      state.visible = true
      return
    }
    cancel(key)
    const controller = new AbortController()
    state.controller = controller
    state.started = Date.now()
    timer ??= setInterval(() => { now.value = Date.now() }, 100)
    try {
      const context = await contextFor()
      if (controller.signal.aborted) return
      const messages = [...context.messages, { role: 'user' as const, content: i18n.global.t('chat.generateSuggestionsPrompt') }]
      const response = target.custom
        ? await chat(target.custom, messages, { temperature: 1 }, controller.signal)
        : await v1Api.chatCompletion({ messages, temperature: 1, model: target.builtin, mode: 'suggestions' }, controller.signal)
      if (controller.signal.aborted) return
      const text = response.replace(/```(?:json)?/gi, '').trim()
      let items = text.split(/[;；\n]/)
      if (text.startsWith('[')) {
        try {
          const parsed = JSON.parse(text)
          if (Array.isArray(parsed)) items = parsed.filter(item => typeof item === 'string')
        } catch { /* 非 JSON 时沿用分隔符解析 */ }
      }
      state.items = items.map(item => item.trim()).filter(Boolean).slice(0, 5)
      state.visible = state.items.length > 0
      state.snapshot = snapshot
    } catch (err) {
      if (!controller.signal.aborted) throw err
    } finally {
      if (state.controller === controller) state.controller = undefined
      stopIfIdle()
    }
  }
  return { suggestions, showSuggestions, lastSuggestionsMessagesSnapshot, suggestionsWaitTime,
    isGeneratingSuggestions, pending, generate, discard, discardAll, cancelSuggestions: () => cancel(currentKey.value) }
}
