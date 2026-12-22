import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'
import type { Character, Message, CustomModelConfig, SyncStatus } from '@/types'
import {
  getChatHistory,
  saveChatHistory,
  clearChatHistory,
  exportChatHistory,
  exportChatHistoryAsText,
  importChatHistory,
  getChatSessions,
  createChatSession,
  getChatSession,
  renameChatSession,
  duplicateChatSession,
  updateChatSessionModelBinding,
  deleteChatSession,
  resetChatSessions,
  clearAllChatSessions,
  getActiveChatSessionId,
  setActiveChatSessionId
} from '@/utils/db'
import type { ChatSessionMeta, ChatModelBinding } from '@/utils/db'
import { useUserStore } from './user'
import { useUserDataStore } from './userData'
import { buildContext } from '@/utils/contextBuilder'
import { streamChat } from '@/utils/llmClient'
import { getLocalFriends, isLocalFriend, getLocalFriend, pinFriendToTop } from '@/utils/localFriendStorage'
import { modelsApi, v1Api, chatSyncApi } from '@/api'
import { generateId } from '@/utils/uuid'
import { config } from '@/utils/config'
import { i18n } from '@/locales'
import { sessionKey, suggestionButtonKey, useSessionSuggestions, type ReplyTarget } from './sessionSuggestions'

function useCustomModelConfig(): CustomModelConfig {
  try {
    const useCustomModel = localStorage.getItem('role_play_use_custom_model') === 'true'
    if (useCustomModel) {
      const config = JSON.parse(localStorage.getItem('role_play_custom_model_config') || '{}')
      return {
        provider: config.provider || 'openai',
        api_key: config.api_key || '',
        api_url: config.api_url || '',
        default_model: config.default_model || '',
      }
    }
  } catch {}
  
  const apiUrl = localStorage.getItem('role_play_api_url') || ''
  const apiKey = localStorage.getItem('role_play_api_key') || ''
  const defaultModel = localStorage.getItem('role_play_default_model') || ''
  
  return {
    provider: 'openai',
    api_key: apiKey,
    api_url: apiUrl,
    default_model: defaultModel,
  }
}

function flattenCharacter(character: any): Character {
  if (character.data) {
    const data = character.data
    return {
      ...data,
      id: character.role_play?.id || character.id,
      role_play: character.role_play,
      data: character.data,
      character_book: { entries: data.character_book?.entries || [] },
      regex_scripts: data.extensions?.regex_scripts || data.regex_scripts || []
    }
  }
  return {
    ...character,
    character_book: { entries: character.character_book?.entries || [] },
    regex_scripts: character.extensions?.regex_scripts || character.regex_scripts || []
  }
}

interface StreamContext {
  characterId: string
  sessionId: string
  messages: Message[]
  streamingContent: string
  abortController: AbortController
  startTime: number
  timerInterval: ReturnType<typeof setInterval> | null
  currentWaitTime: string
}

export interface QuickSwitchConversation {
  characterId: string
  sessionId: string
  characterName: string
  sessionTitle: string
  visitedAt: number
}

const recentConversationsStorageKey = 'role_play_recent_conversations'
const MAX_RECENT_CONVERSATIONS = 6

function getCharacterRecordId(character: any): string {
  return character?.role_play?.id || character?.id || ''
}

function getCharacterRecordName(character: any): string {
  return character?.name || character?.data?.name || character?.role_play?.name || ''
}

function readRecentConversations(): QuickSwitchConversation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(recentConversationsStorageKey) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(item => item && typeof item.characterId === 'string' && item.characterId
        && typeof item.sessionId === 'string' && item.sessionId)
      .map(item => ({
        characterId: item.characterId,
        sessionId: item.sessionId,
        characterName: typeof item.characterName === 'string' ? item.characterName : '',
        sessionTitle: typeof item.sessionTitle === 'string' ? item.sessionTitle : '',
        visitedAt: typeof item.visitedAt === 'number' ? item.visitedAt : 0
      }))
      .slice(0, MAX_RECENT_CONVERSATIONS)
  } catch {
    return []
  }
}

export const useChatStore = defineStore('chat', () => {
  const characters = ref<Character[]>([])
  const userCharacters = ref<Character[]>([])
  const sharedCharacters = ref<Character[]>([])
  const localCharacters = ref<Character[]>([])
  
  try {
    const cached = localStorage.getItem('characters_list')
    if (cached) {
      characters.value = JSON.parse(cached)
    }
  } catch {
    characters.value = []
  }
  
  try {
    const cached = localStorage.getItem('shared_characters_list')
    if (cached) {
      const parsed = JSON.parse(cached)
      sharedCharacters.value = parsed.characters || []
    }
  } catch {
    sharedCharacters.value = []
  }
  
  try {
    const cached = localStorage.getItem('local_characters_list')
    if (cached) {
      localCharacters.value = JSON.parse(cached)
    }
  } catch {
    localCharacters.value = []
  }
  
  const currentCharacter = ref<Character | null>(null)
  const messages = shallowRef<Message[]>([])
  const isLoading = ref(false)

  // 多对话（多存档）相关状态
  const sessions = ref<ChatSessionMeta[]>([])
  const currentSessionId = ref('')
  // 最近使用过的对话，用于输入区的快捷切换按钮在两个对话间来回切
  const recentConversations = ref<QuickSwitchConversation[]>(readRecentConversations())
  const isQuickSwitching = ref(false)

  function persistRecentConversations(list = recentConversations.value) {
    try {
      localStorage.setItem(recentConversationsStorageKey, JSON.stringify(list))
    } catch {
      // 本地存储不可用时仍保留内存中的最近对话记录
    }
  }

  function updateRecentConversationMeta(
    characterId: string,
    sessionId: string,
    patch: Partial<Pick<QuickSwitchConversation, 'characterName' | 'sessionTitle'>>
  ) {
    let changed = false
    const next = recentConversations.value.map(item => {
      if (item.characterId !== characterId || item.sessionId !== sessionId) return item
      const updated = {
        ...item,
        ...(typeof patch.characterName === 'string' ? { characterName: patch.characterName } : {}),
        ...(typeof patch.sessionTitle === 'string' ? { sessionTitle: patch.sessionTitle } : {})
      }
      if (updated.characterName !== item.characterName || updated.sessionTitle !== item.sessionTitle) {
        changed = true
        return updated
      }
      return item
    })
    if (changed) {
      recentConversations.value = next
      persistRecentConversations(next)
    }
  }

  function rememberRecentConversation(characterId: string, sessionId: string) {
    if (!characterId || !sessionId) return
    const session = sessions.value.find(item => item.id === sessionId)
    const characterName = currentCharacter.value?.id === characterId
      ? (currentCharacter.value?.name || '')
      : (recentConversations.value.find(item => item.characterId === characterId)?.characterName || '')
    const sessionTitle = session?.title
      || recentConversations.value.find(item => item.characterId === characterId && item.sessionId === sessionId)?.sessionTitle
      || ''
    const entry: QuickSwitchConversation = {
      characterId,
      sessionId,
      characterName,
      sessionTitle,
      visitedAt: Date.now()
    }
    const next = [
      entry,
      ...recentConversations.value.filter(item => item.characterId !== characterId || item.sessionId !== sessionId)
    ].slice(0, MAX_RECENT_CONVERSATIONS)
    recentConversations.value = next
    persistRecentConversations(next)
  }

  function forgetRecentConversation(characterId: string, sessionId: string) {
    const next = recentConversations.value.filter(item => item.characterId !== characterId || item.sessionId !== sessionId)
    if (next.length === recentConversations.value.length) return
    recentConversations.value = next
    persistRecentConversations(next)
  }

  function forgetRecentConversationsForCharacter(characterId: string) {
    const next = recentConversations.value.filter(item => item.characterId !== characterId)
    if (next.length === recentConversations.value.length) return
    recentConversations.value = next
    persistRecentConversations(next)
  }

  // 分页相关状态
  const PAGE_SIZE = 10
  const displayCount = ref(PAGE_SIZE)
  const isDisplayAll = ref(true)

  function getEffectiveMessageCount(): number {
    let count = messages.value.length
    
    const lastMessage = messages.value[messages.value.length - 1]
    if (lastMessage && lastMessage.role === 'assistant' && !lastMessage.content?.trim()) {
      count -= 1
    }
    
    return count
  }

  const displayOffset = computed(() => {
    if (isDisplayAll.value) return 0
    return Math.max(0, getEffectiveMessageCount() - displayCount.value)
  })

  const displayedMessages = computed(() =>
    isDisplayAll.value ? messages.value : messages.value.slice(displayOffset.value)
  )

  const hasMoreMessages = computed(() =>
    !isDisplayAll.value && displayOffset.value > 0
  )

  function loadMoreMessages() {
    if (isDisplayAll.value) return
    displayCount.value += PAGE_SIZE
    if (displayCount.value >= getEffectiveMessageCount()) {
      isDisplayAll.value = true
      displayCount.value = getEffectiveMessageCount()
    }
  }

  function resetPagination() {
    displayCount.value = PAGE_SIZE
    isDisplayAll.value = getEffectiveMessageCount() <= PAGE_SIZE
  }
  const isUpdatingInBackground = ref(false)
  const isUpdatingCharactersList = ref(false)
  const isUpdatingUserCharactersList = ref(false)
  const isUpdatingSharedCharactersList = ref(false)
  const error = ref<string | null>(null)
  const streamingContent = ref('')
  const wasManuallyStopped = ref(false)
  const currentWaitTime = ref('0.0')
  const userStore = useUserStore()
  const userName = computed(() => userStore.effectiveUserName)
  const lastCharacterId = ref(localStorage.getItem('role_play_last_character_id') || '')
  const uniqueModels = ref<{ id: string; name: string; is_default: boolean; providers: { id: string; name: string }[] }[]>([])
  
try {
  const cachedModels = localStorage.getItem('role_play_unique_models')
  if (cachedModels) {
    uniqueModels.value = JSON.parse(cachedModels)
  }
} catch {
  uniqueModels.value = []
}

if (!config.backendEnabled) {
  uniqueModels.value = []
  localStorage.removeItem('role_play_unique_models')
}

const globalDefaultModel = ref('')
  const selectedModel = ref(localStorage.getItem('role_play_selected_model') || '')
  const lastSelectedModel = ref('')
  
  const useCustomModel = ref(!config.backendEnabled || localStorage.getItem('role_play_use_custom_model') === 'true')
  const customModelConfig = ref<CustomModelConfig | null>(null)
  // 当前对话使用的自定义模型配置 ID（对应 modelConfig store 中的配置）
  const customConfigId = ref('')
  
  try {
    const savedConfig = localStorage.getItem('role_play_custom_model_config')
    if (savedConfig) {
      customModelConfig.value = JSON.parse(savedConfig)
    }
  } catch (e) {
    console.error('Failed to load custom model config:', e)
  }

  const backgroundStreams = shallowRef(new Map<string, StreamContext>())
  const currentKey = computed(() => sessionKey(currentCharacter.value?.id || '', currentSessionId.value))
  const suggestionTasks = useSessionSuggestions(currentKey)
  const { suggestions, showSuggestions, isGeneratingSuggestions, lastSuggestionsMessagesSnapshot,
    suggestionsWaitTime, cancelSuggestions } = suggestionTasks
  const unread = ref(new Map<string, string>())
  const unreadStorageKey = 'role_play_unread_sessions'
  try {
    unread.value = new Map(JSON.parse(localStorage.getItem(unreadStorageKey) || '[]'))
  } catch { /* 旧版或不可用的本地标记不影响对话 */ }

  function setUnread(characterId: string, sessionId: string, value: boolean) {
    const key = sessionKey(characterId, sessionId)
    if (value) unread.value.set(key, characterId)
    else if (!unread.value.delete(key)) return
    try { localStorage.setItem(unreadStorageKey, JSON.stringify([...unread.value])) } catch { /* 保留内存状态 */ }
  }
  function hasUnreadSession(id: string) {
    return unread.value.has(sessionKey(currentCharacter.value?.id || '', id))
  }
  function hasUnreadCharacter(id: string) {
    return [...unread.value.values()].includes(id)
  }
  function isSessionStreaming(id: string) {
    return backgroundStreams.value.has(sessionKey(currentCharacter.value?.id || '', id))
  }
  function isConversationStreaming(characterId: string, sessionId: string) {
    return backgroundStreams.value.has(sessionKey(characterId, sessionId))
  }
  function isConversationUnread(characterId: string, sessionId: string) {
    return unread.value.has(sessionKey(characterId, sessionId))
  }

  const quickSwitchCandidates = computed<QuickSwitchConversation[]>(() => {
    const currentId = currentCharacter.value?.id || ''
    if (!currentId || !currentSessionId.value) return []
    const currentSession = currentSessionId.value
    const currentCharacterName = currentCharacter.value?.name || ''
    const candidates: QuickSwitchConversation[] = []
    const seen = new Set<string>()
    const add = (characterId: string, sessionId: string, characterName = '', sessionTitle = '') => {
      if (!characterId || !sessionId) return
      if (characterId === currentId && sessionId === currentSession) return
      const key = sessionKey(characterId, sessionId)
      if (seen.has(key)) return
      seen.add(key)
      candidates.push({ characterId, sessionId, characterName, sessionTitle, visitedAt: 0 })
    }

    for (const item of recentConversations.value) {
      add(item.characterId, item.sessionId, item.characterName, item.sessionTitle)
    }

    // 首次使用尚无最近记录时，优先选当前角色下最近的另一个对话
    const otherSessions = [...sessions.value]
      .filter(session => session.id !== currentSession)
      .sort((a, b) => b.updatedAt - a.updatedAt)
    for (const session of otherSessions) {
      add(currentId, session.id, currentCharacterName, session.title || '')
    }

    // 再回退到其他角色上次打开的对话，升级后无需先手动切换一次即可使用
    for (const friend of userStore.friendCharacters || []) {
      const friendId = getCharacterRecordId(friend)
      if (!friendId || friendId === currentId) continue
      add(friendId, getActiveChatSessionId(friendId), getCharacterRecordName(friend))
    }
    return candidates
  })
  const quickSwitchTarget = computed(() => quickSwitchCandidates.value[0] || null)

  function isCurrent(ctx: StreamContext) {
    return currentCharacter.value?.id === ctx.characterId && currentSessionId.value === ctx.sessionId
  }
  function discardSession(characterId: string, id: string) {
    const key = sessionKey(characterId, id)
    const ctx = backgroundStreams.value.get(key)
    if (ctx) {
      ctx.abortController.abort()
      stopTimerFor(ctx)
      const next = new Map(backgroundStreams.value)
      next.delete(key)
      backgroundStreams.value = next
    }
    suggestionTasks.discard(key)
    setUnread(characterId, id, false)
  }
  function discardCharacter(characterId: string) {
    for (const ctx of backgroundStreams.value.values()) {
      if (ctx.characterId === characterId) discardSession(characterId, ctx.sessionId)
    }
    suggestionTasks.discardAll(characterId)
    forgetRecentConversationsForCharacter(characterId)
    for (const [key, owner] of unread.value) {
      if (owner === characterId) setUnread(characterId, JSON.parse(key)[1], false)
    }
  }
  
  // 滚动位置存储（从 localStorage 加载）
  const scrollPositions = ref<Map<string, number>>(new Map())
  
  // 初始化时从 localStorage 加载滚动位置
  try {
    const savedPositions = localStorage.getItem('role_play_scroll_positions')
    if (savedPositions) {
      const positionsObj = JSON.parse(savedPositions)
      const positionsMap = new Map<string, number>()
      for (const [key, value] of Object.entries(positionsObj)) {
        positionsMap.set(key, value as number)
      }
      scrollPositions.value = positionsMap
    }
  } catch (e) {
    console.error('Failed to load scroll positions from localStorage:', e)
  }
  
  const isStreaming = computed(() => backgroundStreams.value.has(currentKey.value))

  const currentSession = computed<ChatSessionMeta | null>(() => {
    return sessions.value.find(s => s.id === currentSessionId.value) || null
  })

  function updateSessionMetaInList(sessionId: string, patch: Partial<ChatSessionMeta>) {
    sessions.value = sessions.value.map(s => (s.id === sessionId ? { ...s, ...patch } : s))
  }

  function makeGreetingMessage(): Message[] {
    if (!currentCharacter.value?.first_mes) return []
    return [{
      id: generateId(),
      role: 'assistant',
      name: currentCharacter.value.name,
      content: currentCharacter.value.first_mes,
      isGreeting: true,
      avatar: currentCharacter.value.avatar
    }]
  }

  function buildPreview(messages: Message[]): string {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]
      if (msg.role === 'system') continue
      const content = (msg.content || '').replace(/\s+/g, ' ').trim()
      if (content) return content.slice(0, 60)
    }
    return ''
  }

  async function persistMessages(characterId: string, list: Message[], sessionId?: string): Promise<void> {
    const targetSession = sessionId || currentSessionId.value
    await saveChatHistory(characterId, list as any, targetSession)
    if (targetSession && currentCharacter.value?.id === characterId) {
      const existing = sessions.value.find(s => s.id === targetSession)
      const firstUser = list.find(m => m.role === 'user' && (m.content || '').trim())
      const derivedTitle = firstUser ? (firstUser.content || '').replace(/\s+/g, ' ').trim().slice(0, 30) : ''
      const title = existing?.title || derivedTitle
      updateSessionMetaInList(targetSession, {
        title,
        messageCount: list.length,
        preview: buildPreview(list),
        updatedAt: Date.now()
      })
      if (title) updateRecentConversationMeta(characterId, targetSession, { sessionTitle: title })
    }
  }

  function normalizeHistory(history: any[]): Message[] {
    return history
      .filter(msg => {
        const content = msg.content || ''
        return !content.includes('[测试内容]') && !content.includes('STA2N')
      })
      .map(msg => ({
        ...msg,
        id: msg.id || generateId()
      }))
  }

  async function loadSessionsForCharacter(characterId: string): Promise<void> {
    const list = await getChatSessions(characterId)
    if (currentCharacter.value?.id !== characterId) return
    sessions.value = list
    const active = getActiveChatSessionId(characterId)
    const resolved = list.some(s => s.id === active) ? active : (list[0]?.id || '')
    currentSessionId.value = resolved
    if (resolved) setActiveChatSessionId(characterId, resolved)
  }

  async function reloadMessagesFromSession(characterId: string): Promise<void> {
    if (currentCharacter.value?.id !== characterId) return
    const sessionId = currentSessionId.value
    const key = sessionKey(characterId, sessionId)
    streamingContent.value = ''
    currentWaitTime.value = '0.0'
    const running = backgroundStreams.value.get(key)
    if (running) {
      messages.value = [...running.messages]
      streamingContent.value = running.streamingContent
      currentWaitTime.value = running.currentWaitTime
      resetPagination()
      setUnread(characterId, sessionId, false)
      rememberRecentConversation(characterId, sessionId)
      return
    }
    if (!currentSessionId.value) {
      messages.value = makeGreetingMessage()
      resetPagination()
      return
    }
    const detail = await getChatSession(characterId, sessionId)
    if (currentKey.value !== key) return
    setUnread(characterId, sessionId, false)
    rememberRecentConversation(characterId, sessionId)
    if (detail?.session.title) {
      updateRecentConversationMeta(characterId, sessionId, { sessionTitle: detail.session.title })
    }
    messages.value = normalizeHistory(detail?.messages || [])
    if (messages.value.length === 0) {
      messages.value = makeGreetingMessage()
      // 新会话/空会话把开场白落盘，保证会话列表中的消息数与实际显示一致
      if (messages.value.length > 0) {
        await persistMessages(characterId, messages.value, currentSessionId.value)
      }
    }
    resetPagination()
  }

  async function refreshSessions(): Promise<void> {
    const id = currentCharacter.value?.id
    if (!id) return
    const list = await getChatSessions(id)
    if (currentCharacter.value?.id === id) sessions.value = list
  }

  const hasMessages = computed(() => messages.value.length > 0)
  
  const totalMessagesCount = computed(() => getEffectiveMessageCount())
  
  const totalCharactersCount = computed(() => {
    let count = 0
    for (const msg of messages.value) {
      if (msg.content) {
        count += msg.content.length
      }
    }
    return count
  })
  
  const totalTokensCount = computed(() => {
    const chatMessages = messages.value.map(m => ({
      role: m.role,
      content: m.content || '',
      name: m.name
    }))
    return countChatTokens(chatMessages)
  })
  
  const isAnonymous = computed(() => userStore.isAnonymous)
  
  const canUseBuiltInModel = computed(() => config.backendEnabled && !userStore.isAnonymous)
  
  const mustUseCustomModel = computed(() => userStore.isAnonymous && !useCustomModel.value)

  /** 读取当前对话绑定的模型设置 */
  function getSessionModelBinding(): ChatModelBinding {
    return {
      useCustomModel: useCustomModel.value,
      selectedModel: selectedModel.value || undefined,
      customConfigId: customConfigId.value || undefined,
      customModel: customModelConfig.value?.default_model || undefined
    }
  }

  /** 把当前模型设置写回当前对话（切换对话/改模型时调用） */
  function persistSessionModelBinding(sessionId = currentSessionId.value) {
    const characterId = currentCharacter.value?.id
    if (!characterId || !sessionId) return
    const binding = JSON.parse(JSON.stringify(getSessionModelBinding()))
    updateSessionMetaInList(sessionId, { modelBinding: binding })
    updateChatSessionModelBinding(characterId, sessionId, binding).catch(err => {
      console.error('Failed to persist session model binding:', err)
    })
  }

  /**
   * 切换对话时应用该对话自己的模型设置。
   * 没有绑定过的老对话，沿用当前（全局）设置，不改动用户的选择。
   */
  function applySessionModelBinding(sessionId: string) {
    const binding = sessions.value.find(s => s.id === sessionId)?.modelBinding

    // 老对话没有绑定：沿用当前全局设置，并立即固化，避免之后被其他对话带跑
    if (!binding) {
      persistSessionModelBinding(sessionId)
      return
    }

    if (typeof binding.useCustomModel === 'boolean') {
      useCustomModel.value = config.backendEnabled ? binding.useCustomModel : true
    }
    if (binding.selectedModel !== undefined) {
      selectedModel.value = binding.selectedModel
    }
    if (binding.customConfigId !== undefined) {
      customConfigId.value = binding.customConfigId
    }
    if (binding.customModel) {
      customModelConfig.value = customModelConfig.value
        ? { ...customModelConfig.value, default_model: binding.customModel }
        : customModelConfig.value
    }
  }

  function setSelectedModel(modelId: string) {
    selectedModel.value = modelId
    localStorage.setItem('role_play_selected_model', modelId)
    lastSelectedModel.value = modelId
    persistSessionModelBinding()
  }

  function setUseCustomModel(use: boolean) {
    const nextValue = config.backendEnabled ? use : true
    useCustomModel.value = nextValue
    localStorage.setItem('role_play_use_custom_model', nextValue.toString())
    persistSessionModelBinding()
  }

  function setCustomModelConfig(config: CustomModelConfig | null) {
    customModelConfig.value = config
    if (config) {
      localStorage.setItem('role_play_custom_model_config', JSON.stringify(config))
    } else {
      localStorage.removeItem('role_play_custom_model_config')
    }
    persistSessionModelBinding()
  }

  /** 记录当前使用的自定义模型配置（配置 ID，来自 modelConfig store） */
  function setCustomConfigId(id: string) {
    customConfigId.value = id
    persistSessionModelBinding()
  }

  function setLastCharacterId(id: string) {
    lastCharacterId.value = id
    localStorage.setItem('role_play_last_character_id', id)
  }

  function setCurrentCharacter(character: Character | null) {
    currentCharacter.value = character
  }

  function captureTarget(): ReplyTarget {
    return {
      character: currentCharacter.value!, sessionId: currentSessionId.value,
      custom: useCustomModel.value && customModelConfig.value ? { ...customModelConfig.value } : null,
      builtin: selectedModel.value || globalDefaultModel.value,
    }
  }

  async function generateSuggestions(force = false, target = captureTarget(), history = messages.value) {
    if (!target.character || !target.sessionId || localStorage.getItem(suggestionButtonKey) === 'false') return
    const key = sessionKey(target.character.id, target.sessionId)
    if (backgroundStreams.value.has(key)) return
    try {
      if (!target.custom && userStore.isAnonymous) throw new Error(i18n.global.t('chat.loginFirstForBuiltinModel'))
      if (!target.custom && !target.builtin) throw new Error(i18n.global.t('chat.selectModelFirst'))
      if (target.custom && (!target.custom.api_key || !target.custom.api_url || !target.custom.default_model)) {
        throw new Error(i18n.global.t('chat.completeCustomModelConfig'))
      }
      const filtered = history.filter(m => m.role !== 'system').map(({ role, content }) => ({ role, content }))
      await suggestionTasks.generate(target, history, () => buildLocalContext(filtered, '', target.character), force)
    } catch (err: any) {
      if (key === currentKey.value) error.value = err.message || '建议生成失败'
    }
  }

  // 保存滚动位置
  function saveScrollPosition(characterId: string, scrollTop: number) {
    const newMap = new Map(scrollPositions.value).set(characterId, scrollTop)
    scrollPositions.value = newMap
    
    // 同步到 localStorage
    try {
      const positionsObj: Record<string, number> = {}
      newMap.forEach((value, key) => {
        positionsObj[key] = value
      })
      localStorage.setItem('role_play_scroll_positions', JSON.stringify(positionsObj))
    } catch (e) {
      console.error('Failed to save scroll positions to localStorage:', e)
    }
  }

  // 获取滚动位置
  function getScrollPosition(characterId: string): number | undefined {
    return scrollPositions.value.get(characterId)
  }

  // 清除滚动位置
  function clearScrollPosition(characterId: string) {
    const newMap = new Map(scrollPositions.value)
    newMap.delete(characterId)
    scrollPositions.value = newMap
    
    // 同步到 localStorage
    try {
      const positionsObj: Record<string, number> = {}
      newMap.forEach((value, key) => {
        positionsObj[key] = value
      })
      localStorage.setItem('role_play_scroll_positions', JSON.stringify(positionsObj))
    } catch (e) {
      console.error('Failed to save scroll positions to localStorage:', e)
    }
  }

  function isJailbreakEnabled(): boolean {
    return presets.value.some(p => p.name === '破限' && p.enabled)
  }

  let syncRafId: number | null = null
  function syncStreamToView(ctx: StreamContext) {
    if (!isCurrent(ctx) || syncRafId !== null) return
    syncRafId = requestAnimationFrame(() => {
      syncRafId = null
      const active = backgroundStreams.value.get(currentKey.value)
      if (active) {
        messages.value = [...active.messages]
        streamingContent.value = active.streamingContent
        currentWaitTime.value = active.currentWaitTime
      }
    })
  }

  function startTimerFor(ctx: StreamContext) {
    if (ctx.timerInterval) clearInterval(ctx.timerInterval)
    ctx.startTime = Date.now()
    ctx.currentWaitTime = '0.0'
    ctx.timerInterval = setInterval(() => {
      const now = Date.now()
      ctx.currentWaitTime = ((now - ctx.startTime) / 1000).toFixed(1)
      if (isCurrent(ctx)) {
        currentWaitTime.value = ctx.currentWaitTime
      }
    }, 100)
  }

  function stopTimerFor(ctx: StreamContext) {
    if (ctx.timerInterval) {
      clearInterval(ctx.timerInterval)
      ctx.timerInterval = null
    }
  }

  async function loadLocalCharacters() {
    try {
      const friends = await getLocalFriends()
      localCharacters.value = friends
      localStorage.setItem('local_characters_list', JSON.stringify(friends))
    } catch (e) {
      console.error('Failed to load local friends:', e)
      localCharacters.value = []
    }
  }

  async function loadCharacters() {
    const cachedCharacters = localStorage.getItem('characters_list')
    if (cachedCharacters) {
      try {
        const parsed = JSON.parse(cachedCharacters)
        characters.value = parsed
      } catch (e) {
        console.error('解析缓存角色列表失败:', e)
      }
    }
    
    isUpdatingCharactersList.value = true
    try {
      const localChars = await getLocalFriends()
      characters.value = localChars
    } catch (e: any) {
      error.value = e.message
    } finally {
      isUpdatingCharactersList.value = false
    }
  }

  async function loadUserCharacters(_userId: string) {
    const localChars = await getLocalFriends()
    userCharacters.value = localChars
  }

  async function loadSharedCharacters() {
    sharedCharacters.value = []
    isUpdatingSharedCharactersList.value = false
  }

  async function createUserCharacter(_userId: string, character: Partial<Character>) {
    const { saveLocalFriend } = await import('@/utils/localFriendStorage')
    const newChar = await saveLocalFriend(character as any)
    userCharacters.value = await getLocalFriends()
    return newChar
  }

  async function updateUserCharacter(_userId: string, charId: string, data: Partial<Character>) {
    const { updateLocalFriendData } = await import('@/utils/localFriendStorage')
    await updateLocalFriendData(charId, data)
    userCharacters.value = await getLocalFriends()
    const updated = userCharacters.value.find(c => c.id === charId)
    return updated || null
  }

  async function deleteUserCharacter(_userId: string, charId: string) {
    const { removeLocalFriend } = await import('@/utils/localFriendStorage')
    await removeLocalFriend(charId)
    userCharacters.value = userCharacters.value.filter(c => c.id !== charId)
  }

  async function buildLocalContext(history: { role: string; content: string }[], userMessage: string, character = currentCharacter.value!) {
    const userDataStore = useUserDataStore()
    if (!userDataStore.isLoaded) {
      await userDataStore.load()
    }
    
    return buildContext({
      character,
      history,
      userMessage,
      userName: userName.value,
      userWorldInfo: userDataStore.enabledWorldInfo,
      userPresets: userDataStore.enabledPresets,
      userRegexScripts: userDataStore.enabledRegexScripts
    })
  }

  async function loadModels(forceRefresh = false) {
    if (!config.backendEnabled || userStore.isAnonymous) {
      uniqueModels.value = []
      globalDefaultModel.value = ''
      localStorage.removeItem('role_play_unique_models')
      return
    }
    
    if (!forceRefresh && uniqueModels.value.length > 0) {
      return
    }
    
    try {
      const result = await modelsApi.listUnique()
      uniqueModels.value = result.models || []
      
      localStorage.setItem('role_play_unique_models', JSON.stringify(result.models))
      
      const defaultModel = result.models?.find((m: any) => m.is_default)
      globalDefaultModel.value = defaultModel?.id || ''

      const availableModelIds = uniqueModels.value.map(m => m.id)
      if (selectedModel.value && !availableModelIds.includes(selectedModel.value)) {
        selectedModel.value = globalDefaultModel.value || ''
        if (selectedModel.value) {
          localStorage.setItem('role_play_selected_model', selectedModel.value)
        } else {
          localStorage.removeItem('role_play_selected_model')
        }
      }

      if (!selectedModel.value && globalDefaultModel.value) {
        selectedModel.value = globalDefaultModel.value
        localStorage.setItem('role_play_selected_model', selectedModel.value)
      }
    } catch (e: any) {
      console.error('Failed to load models:', e)
    }
  }

  async function selectCharacter(character: Character, targetSessionId?: string) {
    if (isLoading.value) return
    const flatCharacter = flattenCharacter(character)
    const characterId = flatCharacter.role_play?.id || flatCharacter.id
    
    isLoading.value = true
    error.value = null
    
    messages.value = []
    streamingContent.value = ''
    currentWaitTime.value = '0.0'
    
    try {
      let fullCharacter: Character | null = null
      
      const charId2 = flatCharacter.role_play?.id || characterId
      
      if (await isLocalFriend(charId2)) {
        fullCharacter = await getLocalFriend(charId2)
      } else {
        fullCharacter = flatCharacter
      }
      
      if (fullCharacter) {
        currentCharacter.value = flattenCharacter(fullCharacter)
      } else {
        currentCharacter.value = flatCharacter
      }
    } catch (e) {
      console.error('Failed to load character:', e)
      currentCharacter.value = flatCharacter
    }

    setLastCharacterId(currentCharacter.value.id)

    try {
      await loadSessionsForCharacter(characterId)
      if (targetSessionId && sessions.value.some(session => session.id === targetSessionId)) {
        currentSessionId.value = targetSessionId
        if (characterId) setActiveChatSessionId(characterId, targetSessionId)
      }
      await reloadMessagesFromSession(characterId)
      applySessionModelBinding(currentSessionId.value)
    } finally {
      isLoading.value = false
    }
  }

  /** 切换对话（会话） */
  async function switchChatSession(sessionId: string): Promise<boolean> {
    if (!currentCharacter.value) return false
    const characterId = currentCharacter.value.id
    if (!sessionId || sessionId === currentSessionId.value) return true

    if (isLoading.value) return false

    const exists = sessions.value.some(s => s.id === sessionId)
    if (!exists) {
      await refreshSessions()
      if (!sessions.value.some(s => s.id === sessionId)) return false
    }

    // 切换前把当前对话的模型设置写回它自己
    persistSessionModelBinding()

    isLoading.value = true
    currentSessionId.value = sessionId
    setActiveChatSessionId(characterId, sessionId)
    try {
      await reloadMessagesFromSession(characterId)
      // 应用目标对话自己的模型设置，互不影响
      applySessionModelBinding(sessionId)
    } finally {
      isLoading.value = false
    }
    return true
  }

  async function switchToConversation(characterId: string, sessionId: string): Promise<boolean> {
    if (!characterId || !sessionId || isLoading.value) return false

    if (currentCharacter.value?.id === characterId) {
      if (currentSessionId.value === sessionId) return true
      return switchChatSession(sessionId)
    }

    const availableCharacters: any[] = [
      ...(userStore.friendCharacters || []),
      ...localCharacters.value,
      ...characters.value,
      ...userCharacters.value,
      ...sharedCharacters.value
    ]
    let character: any = availableCharacters.find(item => getCharacterRecordId(item) === characterId)
    if (!character) character = await getLocalFriend(characterId)
    if (!character) return false

    // 目标会话可能已删除；先确认存在，避免切到该角色的默认会话
    const targetSessions = await getChatSessions(characterId)
    if (!targetSessions.some(session => session.id === sessionId)) return false

    persistSessionModelBinding()
    await selectCharacter(character, sessionId)
    return currentCharacter.value?.id === characterId && currentSessionId.value === sessionId
  }

  /** 切到最近使用过的另一个对话（通常用于两个对话之间来回切） */
  async function switchToQuickConversation(): Promise<boolean> {
    if (isQuickSwitching.value || isLoading.value) return false
    const candidates = [...quickSwitchCandidates.value]
    if (!candidates.length) return false

    isQuickSwitching.value = true
    try {
      for (const target of candidates) {
        const switched = await switchToConversation(target.characterId, target.sessionId)
        if (switched) return true
        if (currentCharacter.value?.id === target.characterId && currentSessionId.value === target.sessionId) return true
        forgetRecentConversation(target.characterId, target.sessionId)
        if (target.characterId !== currentCharacter.value?.id
          && getActiveChatSessionId(target.characterId) === target.sessionId) {
          setActiveChatSessionId(target.characterId, '')
        }
      }
      error.value = i18n.global.t('chat.quickSwitchFailed')
      return false
    } catch (e: any) {
      console.error('Failed to switch conversation:', e)
      error.value = e?.message || i18n.global.t('chat.quickSwitchFailed')
      return false
    } finally {
      isQuickSwitching.value = false
    }
  }

  /** 新建一个对话 */
  async function createNewChatSession(title = ''): Promise<ChatSessionMeta | null> {
    if (!currentCharacter.value) return null
    const characterId = currentCharacter.value.id
    if (isLoading.value) return null

    const greeting = (currentCharacter.value.first_mes)
      ? [{
          id: generateId(),
          role: 'assistant' as const,
          name: currentCharacter.value.name,
          content: currentCharacter.value.first_mes,
          isGreeting: true,
          avatar: currentCharacter.value.avatar
        }]
      : []

    const session = await createChatSession(
      characterId,
      greeting,
      title,
      JSON.parse(JSON.stringify(getSessionModelBinding()))
    )
    if (currentCharacter.value?.id !== characterId) return session
    await refreshSessions()
    await switchChatSession(session.id)
    return session
  }

  /** 复制一个对话（可复制当前对话或指定会话） */
  async function duplicateChatSessionById(sessionId?: string, title?: string): Promise<ChatSessionMeta | null> {
    if (!currentCharacter.value) return null
    const characterId = currentCharacter.value.id
    const sourceId = sessionId || currentSessionId.value
    if (!sourceId) return null

    if (isSessionStreaming(sourceId)) {
      error.value = '当前对话正在生成回复，请先停止生成再复制对话'
      return null
    }

    persistSessionModelBinding()
    const newSession = await duplicateChatSession(characterId, sourceId, title)
    if (!newSession) return null
    if (currentCharacter.value?.id !== characterId) return newSession
    await refreshSessions()
    await switchChatSession(newSession.id)
    return newSession
  }

  /** 以当前对话中某条已完成的回复为结尾，创建一个独立的新对话 */
  async function branchChatSessionFromMessage(messageIndex: number): Promise<ChatSessionMeta | null> {
    if (!currentCharacter.value || !currentSessionId.value) return null
    if (isLoading.value) return null
    const characterId = currentCharacter.value.id
    const sourceMessage = messages.value[messageIndex]
    if (!sourceMessage || sourceMessage.role !== 'assistant' || !(sourceMessage.content || '').trim()) {
      error.value = '请选择已完成的角色回复'
      return null
    }

    persistSessionModelBinding()
    const history = messages.value
      .slice(0, messageIndex + 1)
      .map(message => JSON.parse(JSON.stringify(message)))
    const sourceTitle = currentSession.value?.title || ''
    const branchTitle = sourceTitle ? `${sourceTitle} (分支)` : ''
    const binding = JSON.parse(JSON.stringify(getSessionModelBinding()))
    const newSession = await createChatSession(characterId, history, branchTitle, binding)
    if (currentCharacter.value?.id !== characterId) return newSession
    await refreshSessions()
    await switchChatSession(newSession.id)
    return newSession
  }

  /** 重命名对话 */
  async function renameChatSessionById(sessionId: string, title: string): Promise<boolean> {
    if (!currentCharacter.value) return false
    const characterId = currentCharacter.value.id
    if (!sessionId || !title.trim()) return false
    await renameChatSession(characterId, sessionId, title.trim())
    updateSessionMetaInList(sessionId, { title: title.trim() })
    if (characterId) updateRecentConversationMeta(characterId, sessionId, { sessionTitle: title.trim() })
    return true
  }

  /** 删除对话；若删除的是最后一个，会自动保留一个新的空对话 */
  async function deleteChatSessionById(sessionId: string): Promise<boolean> {
    if (!currentCharacter.value) return false
    const characterId = currentCharacter.value.id
    if (isSessionStreaming(sessionId)) {
      error.value = '当前对话正在生成回复，请先停止生成再删除对话'
      return false
    }

    const wasActive = currentSessionId.value === sessionId
    const remaining = await deleteChatSession(characterId, sessionId)
    discardSession(characterId, sessionId)
    if (characterId) forgetRecentConversation(characterId, sessionId)
    if (currentCharacter.value?.id !== characterId) return true
    if (!wasActive) {
      sessions.value = sessions.value.filter(s => s.id !== sessionId)
      return true
    }
    isLoading.value = true
    try {
      if (!remaining.length) {
        await resetChatSessions(characterId, makeGreetingMessage() as any, JSON.parse(JSON.stringify(getSessionModelBinding())))
      }
      await loadSessionsForCharacter(characterId)
      await reloadMessagesFromSession(characterId)
      applySessionModelBinding(currentSessionId.value)
    } finally {
      isLoading.value = false
    }
    return true
  }
  
  async function updateCharacterInBackground(characterId: string) {
    if (await isLocalFriend(characterId)) return
    
    isUpdatingInBackground.value = true
    try {
      let fullCharacter: Character | null = null
      
      if (await isLocalFriend(characterId)) {
        fullCharacter = await getLocalFriend(characterId)
      }
      
      if (!fullCharacter) {
        isUpdatingInBackground.value = false
        return
      }
      
      if (currentCharacter.value?.id === characterId) {
        currentCharacter.value = fullCharacter
      }
      
      const history = await getChatHistory(characterId, currentSessionId.value || undefined)

      if (currentCharacter.value?.id === characterId) {
        messages.value = normalizeHistory(history)
        if (messages.value.length === 0) {
          messages.value = makeGreetingMessage()
        }
      }
    } catch (e) {
      console.error('后台更新角色数据失败:', e)
    } finally {
      isUpdatingInBackground.value = false
    }
  }

  async function executeStream(
    target: ReplyTarget,
    userMessageContent: string,
    historyForApi: { role: string; content: string }[],
    existingMessages: Message[],
    initialSave?: Promise<void>
  ) {
    const { character, sessionId, custom, builtin } = target
    const characterId = character.id
    const key = sessionKey(characterId, sessionId)
    if (!sessionId || backgroundStreams.value.has(key)) return
    const ctx: StreamContext = {
      characterId, sessionId, messages: [...existingMessages], streamingContent: '',
      abortController: new AbortController(), startTime: Date.now(), timerInterval: null, currentWaitTime: '0.0'
    }
    const { signal } = ctx.abortController
    const ownsTask = () => backgroundStreams.value.get(key) === ctx
    backgroundStreams.value = new Map(backgroundStreams.value).set(key, ctx)
    suggestionTasks.discard(key)
    startTimerFor(ctx)
    let completed = false
    try {
      // 先注册任务、固定会话和模型，再等待用户消息落盘，避免快速切换串话。
      await initialSave
      if (signal.aborted) return
      const context = await buildLocalContext(historyForApi, userMessageContent, character)
      if (signal.aborted) return
      if (!custom && userStore.isAnonymous) throw new Error('匿名用户只能使用自定义模型，请先配置您的 API Key')
      const chunks = custom
        ? streamChat(custom, context.messages, { temperature: context.temperature }, signal)
        : v1Api.chatCompletions({
            messages: context.messages.map(({ role, content, name }) => ({ role, content, name })),
            temperature: context.temperature, model: builtin, stream: true, mode: 'chat'
          }, signal)
      const last = ctx.messages.length - 1
      for await (const chunk of chunks) {
        if (signal.aborted || !ownsTask()) break
        if (!chunk) continue
        ctx.streamingContent += chunk
        ctx.messages[last] = { ...ctx.messages[last], content: ctx.streamingContent }
        syncStreamToView(ctx)
      }
      completed = !!ctx.streamingContent.trim() && !ctx.streamingContent.trimStart().startsWith('[Error:')
    } catch (e: any) {
      if (ownsTask() && !signal.aborted && isCurrent(ctx)) error.value = e.message
    } finally {
      stopTimerFor(ctx)
      if (ownsTask()) {
        if (!ctx.streamingContent) ctx.messages.pop()
        else {
          const saved = ctx.messages.filter(m => m.role !== 'system' && !m.content?.includes('[测试内容]') && !m.content?.includes('STA2N'))
          try {
            await persistMessages(characterId, saved, sessionId)
          } catch (e) {
            completed = false
            if (isCurrent(ctx)) error.value = '保存回复失败'
            console.error('Failed to save reply', e)
          }
        }
      }
      if (ownsTask()) {
        const next = new Map(backgroundStreams.value)
        next.delete(key)
        backgroundStreams.value = next
        if (isCurrent(ctx)) {
          messages.value = [...ctx.messages]
          streamingContent.value = ''
          currentWaitTime.value = '0.0'
        }
        if (completed && !signal.aborted) {
          if (!isCurrent(ctx)) setUnread(characterId, sessionId, true)
          void generateSuggestions(true, target, ctx.messages)
        }
      }
    }
  }

  async function sendMessage(content: string): Promise<boolean> {
    if (!currentCharacter.value) return false
    const characterId = currentCharacter.value.id
    if (!currentSessionId.value || isLoading.value || isStreaming.value) return false
    
    // 提前验证配置
    if (userStore.isAnonymous && !useCustomModel.value) {
      error.value = '匿名用户只能使用自定义模型，请先配置您的 API Key'
      return false
    }
    
    if (useCustomModel.value) {
      const config = customModelConfig.value
      if (!config?.api_url || !config?.api_key || !config?.default_model) {
        error.value = '请先完成自定义模型配置（API地址、API密钥、模型名称）'
        return false
      }
    }

    pinFriendToTop(characterId)

    // 立即添加用户消息和空的助手消息
    const userMessage: Message = {
      id: generateId(),
      role: 'user',
      content,
      isSelf: true
    }

    error.value = null

    const assistantMessage: Message = {
      id: generateId(),
      role: 'assistant',
      name: currentCharacter.value.name,
      content: '',
      avatar: currentCharacter.value.avatar
    }

    const allMessages = [...messages.value, userMessage, assistantMessage]

    messages.value = [...allMessages]

    // 发送新消息时，保持当前的分页状态不变
    // 由于新消息是添加到末尾的，当前分页逻辑会自动显示最新消息

    // 立即保存到历史记录，只保存有内容的消息（此时只有用户消息有内容）
    const messagesToSave = messages.value.filter(m => {
      if (m.role === 'system') return false
      const msgContent = m.content || ''
      if (!msgContent.trim()) return false
      return !msgContent.includes('[测试内容]') && !msgContent.includes('STA2N')
    })
    const initialSave = persistMessages(characterId, messagesToSave, currentSessionId.value)

    let historyForApi = messages.value
      .slice(0, -2)
      .filter(m => m.role !== 'system')
      .map(m => ({ role: m.role, content: m.content }))
    
    // 截取最新的 n 条消息
    let historyTruncated = false
    let truncatedCount = 0
    if (config.chatMaxHistory > 0 && historyForApi.length > config.chatMaxHistory) {
      truncatedCount = historyForApi.length - config.chatMaxHistory
      historyForApi = historyForApi.slice(-config.chatMaxHistory)
      historyTruncated = true
    }
    
    // 如果历史记录被截取，添加系统提示
    if (historyTruncated) {
      historyForApi.unshift({
        role: 'system',
        content: i18n.global.t('chat.historyTruncatedForChat', { truncatedCount, maxHistory: config.chatMaxHistory })
      })
    }

    // 异步执行流式响应，不等待
    void executeStream(captureTarget(), content, historyForApi, allMessages, initialSave).catch(console.error)
    return true
  }

  function deleteMessage(index: number) {
    if (isStreaming.value) return
    suggestionTasks.discard(currentKey.value)
    if (index < 0 || index >= messages.value.length) return

    const newMessages = [...messages.value]
    newMessages.splice(index, 1)
    messages.value = newMessages

    if (currentCharacter.value) {
      const messagesToSave = messages.value.filter(m => {
        if (m.role === 'system') return false
        const content = m.content || ''
        return !content.includes('[测试内容]') && !content.includes('STA2N')
      })
      persistMessages(currentCharacter.value.id, messagesToSave as any, currentSessionId.value).catch(err => {
        console.error('Failed to persist messages:', err)
      })
    }
  }

  function editMessage(index: number, newContent: string) {
    if (isStreaming.value) return
    suggestionTasks.discard(currentKey.value)
    if (index < 0 || index >= messages.value.length) return

    const newMessages = [...messages.value]
    newMessages[index] = { ...newMessages[index], content: newContent }
    messages.value = newMessages

    if (currentCharacter.value) {
      const messagesToSave = messages.value.filter(m => {
        if (m.role === 'system') return false
        const content = m.content || ''
        return !content.includes('[测试内容]') && !content.includes('STA2N')
      })
      persistMessages(currentCharacter.value.id, messagesToSave as any, currentSessionId.value).catch(err => {
        console.error('Failed to persist messages:', err)
      })
    }
  }

  async function regenerateFrom(userMessageIndex: number): Promise<boolean> {
    if (!currentCharacter.value) return false
    const characterId = currentCharacter.value.id
    if (!currentSessionId.value || isLoading.value || isStreaming.value) return false
    if (userMessageIndex < 0 || userMessageIndex >= messages.value.length) return false
    if (messages.value[userMessageIndex].role !== 'user') return false

    if (userStore.isAnonymous && !useCustomModel.value) {
      error.value = '匿名用户只能使用自定义模型，请先配置您的 API Key'
      return false
    }
    
    if (useCustomModel.value) {
      const config = customModelConfig.value
      if (!config?.api_url || !config?.api_key || !config?.default_model) {
        error.value = '请先完成自定义模型配置（API地址、API密钥、模型名称）'
        return false
      }
    }

    pinFriendToTop(characterId)

    const userMessage = messages.value[userMessageIndex]

    let historyForApi = messages.value
      .slice(0, userMessageIndex)
      .filter(m => m.role !== 'system')
      .map(m => ({ role: m.role, content: m.content }))
    
    // 截取最新的 n 条消息
    let historyTruncated = false
    let truncatedCount = 0
    if (config.chatMaxHistory > 0 && historyForApi.length > config.chatMaxHistory) {
      truncatedCount = historyForApi.length - config.chatMaxHistory
      historyForApi = historyForApi.slice(-config.chatMaxHistory)
      historyTruncated = true
    }
    
    // 如果历史记录被截取，添加系统提示
    if (historyTruncated) {
      historyForApi.unshift({
        role: 'system',
        content: i18n.global.t('chat.historyTruncatedForChat', { truncatedCount, maxHistory: config.chatMaxHistory })
      })
    }

    const newMessages = [...messages.value.slice(0, userMessageIndex + 1)]

    const assistantMessage: Message = {
      id: generateId(),
      role: 'assistant',
      name: currentCharacter.value.name,
      content: '',
      avatar: currentCharacter.value.avatar
    }
    newMessages.push(assistantMessage)

    messages.value = [...newMessages]

    // 重新生成消息时，保持当前的分页状态不变

    error.value = null

    await executeStream(captureTarget(), userMessage.content, historyForApi, newMessages)
    return true
  }

  function abortStream() {
    const ctx = backgroundStreams.value.get(currentKey.value)
    if (!ctx) return
    ctx.abortController.abort()
    error.value = '已终止'
  }

  function isCharacterStreaming(characterId: string): boolean {
    return [...backgroundStreams.value.values()].some(ctx => ctx.characterId === characterId)
  }

  async function clearHistory() {
    if (!currentCharacter.value) return

    const characterId = currentCharacter.value.id
    discardSession(characterId, currentSessionId.value)
    streamingContent.value = ''
    currentWaitTime.value = '0.0'
    messages.value = makeGreetingMessage()
    await persistMessages(characterId, messages.value, currentSessionId.value)
    resetPagination()
  }

  async function clearCharacterHistory(characterId: string) {
    discardCharacter(characterId)
    // 删除角色时会连同该角色的所有对话一起清理
    await clearAllChatSessions(characterId)

    if (currentCharacter.value?.id === characterId) {
      messages.value = []
      sessions.value = []
      currentSessionId.value = ''
      resetPagination()
    }
  }

  /** 删除当前角色的全部对话历史（保留当前角色） */
  async function clearAllHistoryOfCharacter(): Promise<void> {
    if (!currentCharacter.value) return
    const characterId = currentCharacter.value.id
    if (isCharacterStreaming(characterId)) throw new Error('该角色仍有对话正在生成回复，请先停止生成')
    discardCharacter(characterId)
    const binding = JSON.parse(JSON.stringify(getSessionModelBinding()))
    await resetChatSessions(characterId, makeGreetingMessage() as any, binding)
    await loadSessionsForCharacter(characterId)
    await reloadMessagesFromSession(characterId)
    applySessionModelBinding(currentSessionId.value)
  }

  function downloadChatFile(content: string, extension: 'jsonl' | 'txt', type: string) {
    if (!currentCharacter.value) return
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${currentCharacter.value.name}_chat.${extension}`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function exportChat() {
    if (!currentCharacter.value) return
    const content = await exportChatHistory(currentCharacter.value.id, currentSessionId.value)
    downloadChatFile(content, 'jsonl', 'application/jsonl')
  }

  async function exportChatAsText() {
    if (!currentCharacter.value) return
    const content = await exportChatHistoryAsText(currentCharacter.value.id, currentSessionId.value)
    downloadChatFile(content, 'txt', 'text/plain;charset=utf-8')
  }

  async function importChat(file: File) {
    if (!currentCharacter.value) return
    const key = currentKey.value
    const content = await file.text()
    if (key !== currentKey.value || isStreaming.value) throw new Error('请在原对话停止生成后再导入')
    suggestionTasks.discard(key)
    const count = await importChatHistory(currentCharacter.value.id, content, currentSessionId.value)
    await reloadMessagesFromSession(currentCharacter.value.id)
    await refreshSessions()
    return count
  }

  const syncStatus = ref<SyncStatus | null>(null)
  const isSyncing = ref(false)
  const syncError = ref<string | null>(null)

  async function uploadChatSync() {
    if (!config.backendEnabled) {
      throw new Error('纯前端模式不支持聊天同步')
    }

    if (!currentCharacter.value) {
      throw new Error('请先选择角色')
    }
    
    if (userStore.isAnonymous) {
      throw new Error('请先登录后再使用同步功能')
    }
    
    isSyncing.value = true
    syncError.value = null
    
    try {
      const history = await getChatHistory(currentCharacter.value.id, currentSessionId.value)
      const result = await chatSyncApi.upload(
        currentCharacter.value.id,
        currentCharacter.value.name || '',
        history
      )
      
      await loadSyncStatus()
      
      return result
    } catch (e: any) {
      syncError.value = e.message
      throw e
    } finally {
      isSyncing.value = false
    }
  }

  async function downloadChatSync(syncCode: string) {
    if (!config.backendEnabled) {
      throw new Error('纯前端模式不支持聊天同步')
    }

    if (userStore.isAnonymous) {
      throw new Error('请先登录后再使用同步功能')
    }
    
    if (!currentCharacter.value) {
      throw new Error('请先选择角色')
    }
    
    isSyncing.value = true
    syncError.value = null
    
    try {
      const result = await chatSyncApi.download(syncCode)
      
      if (result.messages && result.messages.length > 0) {
        await persistMessages(currentCharacter.value.id, result.messages as any, currentSessionId.value)
        messages.value = result.messages
        resetPagination()
      }
      
      await loadSyncStatus()
      return result
    } catch (e: any) {
      syncError.value = e.message
      throw e
    } finally {
      isSyncing.value = false
    }
  }

  async function loadSyncStatus() {
    if (!config.backendEnabled || userStore.isAnonymous) {
      syncStatus.value = null
      return
    }
    
    if (!currentCharacter.value?.id) {
      syncStatus.value = null
      return
    }
    
    try {
      syncStatus.value = await chatSyncApi.getStatus(currentCharacter.value.id)
    } catch (e: any) {
      console.error('Failed to load sync status:', e)
    }
  }

  async function cancelChatSync() {
    if (!config.backendEnabled) {
      throw new Error('纯前端模式不支持聊天同步')
    }

    if (!currentCharacter.value?.id) {
      throw new Error('请先选择角色')
    }
    
    try {
      await chatSyncApi.cancel(currentCharacter.value.id)
      await loadSyncStatus()
    } catch (e) {
      throw e
    }
  }

  return {
    characters,
    userCharacters,
    sharedCharacters,
    localCharacters,
    currentCharacter,
    setCurrentCharacter,
    messages,
    isLoading,
    sessions,
    currentSessionId,
    currentSession,
    switchChatSession,
    switchToConversation,
    recentConversations,
    quickSwitchTarget,
    isQuickSwitching,
    switchToQuickConversation,
    createNewChatSession,
    duplicateChatSessionById,
    branchChatSessionFromMessage,
    renameChatSessionById,
    deleteChatSessionById,
    clearAllHistoryOfCharacter,
    wasManuallyStopped,
    // 分页相关
    PAGE_SIZE,
    displayOffset,
    displayedMessages,
    hasMoreMessages,
    loadMoreMessages,
    resetPagination,
    isUpdatingInBackground,
    isUpdatingCharactersList,
    isUpdatingUserCharactersList,
    isUpdatingSharedCharactersList,
    isStreaming,
    error,
    hasMessages,
    streamingContent,
    currentWaitTime,
    userName,
    lastCharacterId,
    setLastCharacterId,
    uniqueModels,
    globalDefaultModel,
    selectedModel,
    setSelectedModel,
    useCustomModel,
    setUseCustomModel,
    customModelConfig,
    setCustomModelConfig,
    customConfigId,
    setCustomConfigId,
    backgroundStreams,
    isAnonymous,
    canUseBuiltInModel,
    mustUseCustomModel,
    // 建议相关状态
    suggestions,
    showSuggestions,
    isGeneratingSuggestions,
    lastSuggestionsMessagesSnapshot,
    suggestionsWaitTime,
    cancelSuggestions,
    generateSuggestions,
    cancelAllSuggestions: () => suggestionTasks.discardAll(),
    hasPendingSuggestions: suggestionTasks.pending,
    isSessionStreaming,
    isConversationStreaming,
    isConversationUnread,
    hasUnreadSession,
    hasUnreadCharacter,
    saveScrollPosition,
    getScrollPosition,
    clearScrollPosition,
    loadLocalCharacters,
    loadCharacters,
    loadUserCharacters,
    loadSharedCharacters,
    createUserCharacter,
    updateUserCharacter,
    deleteUserCharacter,
    buildLocalContext,
    loadModels,
    selectCharacter,
    updateCharacterInBackground,
    sendMessage,
    deleteMessage,
    editMessage,
    regenerateFrom,
    abortStream,
    isCharacterStreaming,
    clearHistory,
    clearCharacterHistory,
    exportChat,
    exportChatAsText,
    importChat,
    syncStatus,
    isSyncing,
    syncError,
    uploadChatSync,
    downloadChatSync,
    loadSyncStatus,
    cancelChatSync,
    totalMessagesCount,
    totalCharactersCount,
    totalTokensCount
  }
})
