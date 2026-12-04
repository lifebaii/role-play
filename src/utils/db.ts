const DB_NAME = 'SillyTavernDB'
const DB_VERSION = 4
const STORE_NAME = 'store'
const FILES_STORE_NAME = 'files'
const CHATS_STORE_NAME = 'chats'
const BACKUPS_STORE_NAME = 'backups'
const CHARACTERS_STORE_NAME = 'characters'

let db: IDBDatabase | null = null
let dbPromise: Promise<IDBDatabase> | null = null

function initDB(): Promise<IDBDatabase> {
  if (db && !db.closed && db.version === DB_VERSION) {
    return Promise.resolve(db)
  }

  if (db && db.version !== DB_VERSION) {
    db.close()
    db = null
    dbPromise = null
  }

  if (dbPromise) {
    return dbPromise
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onerror = (event) => {
      dbPromise = null
      reject('DB Error: ' + (event.target as IDBRequest).error)
    }

    request.onsuccess = (event) => {
      const database = (event.target as IDBRequest).result

      database.onclose = () => {
        db = null
        dbPromise = null
      }

      database.onerror = () => {
        db = null
        dbPromise = null
      }

      database.onversionchange = () => {
        database.close()
        db = null
        dbPromise = null
      }

      db = database
      dbPromise = null
      resolve(database)
    }

    request.onupgradeneeded = (event) => {
      const database = (event.target as IDBRequest).result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME)
      }
      if (!database.objectStoreNames.contains(FILES_STORE_NAME)) {
        database.createObjectStore(FILES_STORE_NAME)
      }
      if (!database.objectStoreNames.contains(CHATS_STORE_NAME)) {
        const chatStore = database.createObjectStore(CHATS_STORE_NAME, { keyPath: 'id' })
        chatStore.createIndex('characterId', 'characterId', { unique: false })
        chatStore.createIndex('updatedAt', 'updatedAt', { unique: false })
      }
      if (!database.objectStoreNames.contains(BACKUPS_STORE_NAME)) {
        const backupStore = database.createObjectStore(BACKUPS_STORE_NAME, { keyPath: 'id' })
        backupStore.createIndex('type', 'type', { unique: false })
        backupStore.createIndex('createdAt', 'createdAt', { unique: false })
      }
      if (!database.objectStoreNames.contains(CHARACTERS_STORE_NAME)) {
        database.createObjectStore(CHARACTERS_STORE_NAME)
      }
    }
  })

  return dbPromise
}

async function getDB(): Promise<IDBDatabase> {
  try {
    const database = await initDB()
    if (database.closed) {
      db = null
      return await initDB()
    }
    return database
  } catch (error) {
    db = null
    dbPromise = null
    return await initDB()
  }
}

function dbSet<T>(key: string, value: T): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([STORE_NAME], 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.put(JSON.parse(JSON.stringify(value)), key)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function dbGet<T>(key: string): Promise<T | null> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([STORE_NAME], 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(key)

      request.onsuccess = () => resolve(request.result || null)
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function dbDelete(key: string): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([STORE_NAME], 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.delete(key)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function fileSet(key: string, file: Blob | File): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([FILES_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(FILES_STORE_NAME)
      const request = store.put(file, key)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function fileGet(key: string): Promise<Blob | null> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([FILES_STORE_NAME], 'readonly')
      const store = transaction.objectStore(FILES_STORE_NAME)
      const request = store.get(key)

      request.onsuccess = () => resolve(request.result || null)
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function fileDelete(key: string): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([FILES_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(FILES_STORE_NAME)
      const request = store.delete(key)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function getAllKeys(storeName: string): Promise<string[]> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([storeName], 'readonly')
      const store = transaction.objectStore(storeName)
      const request = store.getAllKeys()

      request.onsuccess = () => resolve(request.result as string[])
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

async function getByPrefix<T>(storeName: string, prefix: string): Promise<Map<string, T>> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([storeName], 'readonly')
      const store = transaction.objectStore(storeName)
      const request = store.openCursor()
      const results = new Map<string, T>()

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest).result
        if (cursor) {
          if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
            results.set(cursor.key, cursor.value)
          }
          cursor.continue()
        } else {
          resolve(results)
        }
      }

      request.onerror = (event) => reject((event.target as IDBRequest).error)
      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

async function deleteByPrefix(storeName: string, prefix: string): Promise<number> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([storeName], 'readwrite')
      const store = transaction.objectStore(storeName)
      const request = store.openCursor()
      let deletedCount = 0

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest).result
        if (cursor) {
          if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
            cursor.delete()
            deletedCount++
          }
          cursor.continue()
        } else {
          resolve(deletedCount)
        }
      }

      request.onerror = (event) => reject((event.target as IDBRequest).error)
      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

async function getStorageUsage(): Promise<{ store: number; files: number; chats: number; backups: number; total: number }> {
  const storeKeys = await getAllKeys(STORE_NAME)
  const fileKeys = await getAllKeys(FILES_STORE_NAME)
  const chatKeys = await getAllKeys(CHATS_STORE_NAME)
  const backupKeys = await getAllKeys(BACKUPS_STORE_NAME)

  let storeSize = 0
  let filesSize = 0

  try {
    const database = await getDB()

    const storeTx = database.transaction([STORE_NAME], 'readonly')
    const storeObj = storeTx.objectStore(STORE_NAME)
    for (const key of storeKeys) {
      try {
        const val = await new Promise<any>((res) => {
          const req = storeObj.get(key)
          req.onsuccess = () => res(req.result)
          req.onerror = () => res(null)
        })
        if (val) storeSize += JSON.stringify(val).length * 2
      } catch { }
    }

    const fileTx = database.transaction([FILES_STORE_NAME], 'readonly')
    const fileObj = fileTx.objectStore(FILES_STORE_NAME)
    for (const key of fileKeys) {
      try {
        const val = await new Promise<Blob | null>((res) => {
          const req = fileObj.get(key)
          req.onsuccess = () => res(req.result)
          req.onerror = () => res(null)
        })
        if (val) filesSize += val.size
      } catch { }
    }
  } catch { }

  return {
    store: storeSize,
    files: filesSize,
    chats: chatKeys.length,
    backups: backupKeys.length,
    total: storeSize + filesSize
  }
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  name?: string
  content: string
  shouldAnimate?: boolean
  isSelf?: boolean
  avatar?: string
  isGreeting?: boolean
  reasoning?: string
  swipes?: string[]
  currentSwipe?: number
}

export interface ChatRecord {
  id: string
  characterId: string
  chatId: string
  messages: ChatMessage[]
  metadata: Record<string, any>
  updatedAt: number
  createdAt: number
}

export interface BackupRecord {
  id: string
  type: 'chat' | 'settings'
  data: any
  createdAt: number
  label?: string
}

const CHAT_SESSION_INDEX_PREFIX = 'silly_tavern_chat_index_'
const CHAT_SESSION_MESSAGE_PREFIX = 'silly_tavern_chat_session_'
const ACTIVE_CHAT_KEY_PREFIX = 'role_play_active_chat_'

/**
 * 每个对话独立绑定的模型设置。
 * 只保存「选哪个」，不保存 API Key 等敏感信息（自定义配置通过 customConfigId 引用）。
 */
export interface ChatModelBinding {
  useCustomModel: boolean
  selectedModel?: string
  customConfigId?: string
  customModel?: string
}

export interface ChatSessionMeta {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messageCount: number
  preview?: string
  modelBinding?: ChatModelBinding
}

export interface ChatSessionDetail {
  session: ChatSessionMeta
  messages: ChatMessage[]
}

function chatSessionIndexKey(characterId: string): string {
  return `${CHAT_SESSION_INDEX_PREFIX}${characterId}`
}

function chatSessionMessageKey(sessionId: string): string {
  return `${CHAT_SESSION_MESSAGE_PREFIX}${sessionId}`
}

function legacyChatKey(characterId: string): string {
  return `silly_tavern_chat_${characterId}`
}

function createSessionId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {}
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function buildChatPreview(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (message.role === 'system') continue
    const content = (message.content || '').replace(/\s+/g, ' ').trim()
    if (content) return content.slice(0, 60)
  }
  return ''
}

function deriveChatTitle(messages: ChatMessage[]): string {
  // 标题只取第一条用户消息，避免把开场白当成对话标题
  const firstUser = messages.find(m => m.role === 'user' && (m.content || '').trim())
  if (!firstUser) return ''
  const title = (firstUser.content || '').replace(/\s+/g, ' ').trim()
  return title.slice(0, 30)
}

export function getActiveChatSessionId(characterId: string): string {
  try {
    return localStorage.getItem(`${ACTIVE_CHAT_KEY_PREFIX}${characterId}`) || ''
  } catch {
    return ''
  }
}

export function setActiveChatSessionId(characterId: string, sessionId: string): void {
  try {
    localStorage.setItem(`${ACTIVE_CHAT_KEY_PREFIX}${characterId}`, sessionId)
  } catch {}
}

// 同一角色的会话初始化需要串行，避免并发时重复迁移民旧数据
const chatSessionLocks = new Map<string, Promise<ChatSessionMeta[]>>()

async function readChatSessionIndex(characterId: string): Promise<ChatSessionMeta[] | null> {
  const index = await dbGet<ChatSessionMeta[]>(chatSessionIndexKey(characterId))
  return Array.isArray(index) ? index : null
}

async function writeChatSessionIndex(characterId: string, sessions: ChatSessionMeta[]): Promise<void> {
  await dbSet(chatSessionIndexKey(characterId), sessions)
}

/**
 * 读取角色的全部会话。
 * 首次访问时会把旧的「一个角色一个聊天记录」数据迁移成一个默认会话。
 */
export async function getChatSessions(characterId: string): Promise<ChatSessionMeta[]> {
  const cached = await readChatSessionIndex(characterId)
  if (cached) return [...cached].sort((a, b) => b.updatedAt - a.updatedAt)

  const pending = chatSessionLocks.get(characterId)
  if (pending) return pending

  const task = (async () => {
    const existing = await readChatSessionIndex(characterId)
    if (existing) return [...existing].sort((a, b) => b.updatedAt - a.updatedAt)

    const now = Date.now()
    const legacyMessages = await dbGet<ChatMessage[]>(legacyChatKey(characterId))
    const messages = Array.isArray(legacyMessages) ? legacyMessages : []
    const session: ChatSessionMeta = {
      id: createSessionId(),
      title: deriveChatTitle(messages),
      createdAt: now,
      updatedAt: now,
      messageCount: messages.length,
      preview: buildChatPreview(messages)
    }

    await dbSet(chatSessionMessageKey(session.id), messages)
    await writeChatSessionIndex(characterId, [session])
    if (legacyMessages !== null) {
      await dbDelete(legacyChatKey(characterId))
    }
    return [session]
  })()

  chatSessionLocks.set(characterId, task)
  try {
    return await task
  } finally {
    chatSessionLocks.delete(characterId)
  }
}

export async function createChatSession(
  characterId: string,
  messages: ChatMessage[] = [],
  title = '',
  modelBinding?: ChatModelBinding
): Promise<ChatSessionMeta> {
  const sessions = await getChatSessions(characterId)
  const now = Date.now()
  const session: ChatSessionMeta = {
    id: createSessionId(),
    title: title || deriveChatTitle(messages),
    createdAt: now,
    updatedAt: now,
    messageCount: messages.length,
    preview: buildChatPreview(messages),
    ...(modelBinding ? { modelBinding } : {})
  }

  await dbSet(chatSessionMessageKey(session.id), messages.map(m => JSON.parse(JSON.stringify(m))))
  await writeChatSessionIndex(characterId, [session, ...sessions])
  setActiveChatSessionId(characterId, session.id)
  return session
}

async function resolveChatSessionId(characterId: string, sessionId?: string): Promise<string> {
  // 显式传入的会话 ID 直接可信（流式生成期间即使索引尚未刷新也要写回原会话）
  if (sessionId) return sessionId

  let sessions = await getChatSessions(characterId)
  if (sessions.length === 0) {
    await resetChatSessions(characterId)
    sessions = await getChatSessions(characterId)
  }
  const savedActive = getActiveChatSessionId(characterId)
  const active = sessions.some(s => s.id === savedActive) ? savedActive : ''
  const resolved = active || sessions[0].id
  if (resolved !== savedActive) setActiveChatSessionId(characterId, resolved)
  return resolved
}

export async function getChatSession(characterId: string, sessionId: string): Promise<ChatSessionDetail | null> {
  const sessions = await getChatSessions(characterId)
  const session = sessions.find(s => s.id === sessionId)
  if (!session) return null
  const messages = await dbGet<ChatMessage[]>(chatSessionMessageKey(sessionId))
  return { session, messages: Array.isArray(messages) ? messages : [] }
}

export async function getChatHistory(characterId: string, sessionId?: string): Promise<ChatMessage[]> {
  const resolved = await resolveChatSessionId(characterId, sessionId)
  const history = await dbGet<ChatMessage[]>(chatSessionMessageKey(resolved))
  return Array.isArray(history) ? history : []
}

export async function saveChatHistory(characterId: string, messages: ChatMessage[], sessionId?: string): Promise<void> {
  const resolved = await resolveChatSessionId(characterId, sessionId)
  await dbSet(chatSessionMessageKey(resolved), messages)

  const sessions = await getChatSessions(characterId)
  const index = sessions.findIndex(s => s.id === resolved)
  const now = Date.now()
  if (index >= 0) {
    const current = sessions[index]
    sessions[index] = {
      ...current,
      title: current.title || deriveChatTitle(messages),
      updatedAt: now,
      messageCount: messages.length,
      preview: buildChatPreview(messages)
    }
  } else {
    sessions.unshift({
      id: resolved,
      title: deriveChatTitle(messages),
      createdAt: now,
      updatedAt: now,
      messageCount: messages.length,
      preview: buildChatPreview(messages)
    })
  }
  await writeChatSessionIndex(characterId, sessions)
}

export async function clearChatHistory(characterId: string, sessionId?: string): Promise<void> {
  await saveChatHistory(characterId, [], sessionId)
}

export async function renameChatSession(characterId: string, sessionId: string, title: string): Promise<void> {
  const sessions = await getChatSessions(characterId)
  const index = sessions.findIndex(s => s.id === sessionId)
  if (index < 0) return
  sessions[index] = { ...sessions[index], title: title.trim() }
  await writeChatSessionIndex(characterId, sessions)
}

export async function updateChatSessionModelBinding(
  characterId: string,
  sessionId: string,
  modelBinding: ChatModelBinding | undefined
): Promise<void> {
  const sessions = await getChatSessions(characterId)
  const index = sessions.findIndex(s => s.id === sessionId)
  if (index < 0) return
  sessions[index] = { ...sessions[index], modelBinding }
  await writeChatSessionIndex(characterId, sessions)
}

export async function duplicateChatSession(
  characterId: string,
  sessionId: string,
  title?: string
): Promise<ChatSessionMeta | null> {
  const detail = await getChatSession(characterId, sessionId)
  if (!detail) return null
  const copyTitle = title !== undefined ? title : detail.session.title
  const binding = detail.session.modelBinding
    ? JSON.parse(JSON.stringify(detail.session.modelBinding))
    : undefined
  return createChatSession(
    characterId,
    detail.messages.map(m => JSON.parse(JSON.stringify(m))),
    copyTitle,
    binding
  )
}

export async function deleteChatSession(characterId: string, sessionId: string): Promise<ChatSessionMeta[]> {
  const sessions = await getChatSessions(characterId)
  const remaining = sessions.filter(s => s.id !== sessionId)
  await dbDelete(chatSessionMessageKey(sessionId))
  await writeChatSessionIndex(characterId, remaining)
  if (getActiveChatSessionId(characterId) === sessionId) {
    if (remaining.length > 0) {
      setActiveChatSessionId(characterId, remaining[0].id)
    } else {
      try {
        localStorage.removeItem(`${ACTIVE_CHAT_KEY_PREFIX}${characterId}`)
      } catch {}
    }
  }
  return remaining
}

export async function clearAllChatSessions(characterId: string): Promise<void> {
  const sessions = await getChatSessions(characterId)
  for (const session of sessions) {
    await dbDelete(chatSessionMessageKey(session.id))
  }
  await dbDelete(chatSessionIndexKey(characterId))
  await dbDelete(legacyChatKey(characterId))
  try {
    localStorage.removeItem(`${ACTIVE_CHAT_KEY_PREFIX}${characterId}`)
  } catch {}
}

/** 清空角色的所有对话并重置为一个空白对话 */
export async function resetChatSessions(
  characterId: string,
  messages: ChatMessage[] = [],
  modelBinding?: ChatModelBinding
): Promise<ChatSessionMeta> {
  const sessions = (await readChatSessionIndex(characterId)) || []
  for (const session of sessions) {
    await dbDelete(chatSessionMessageKey(session.id))
  }
  await dbDelete(legacyChatKey(characterId))

  const now = Date.now()
  const session: ChatSessionMeta = {
    id: createSessionId(),
    title: deriveChatTitle(messages),
    createdAt: now,
    updatedAt: now,
    messageCount: messages.length,
    preview: buildChatPreview(messages),
    ...(modelBinding ? { modelBinding } : {})
  }
  await dbSet(chatSessionMessageKey(session.id), messages.map(m => JSON.parse(JSON.stringify(m))))
  await writeChatSessionIndex(characterId, [session])
  setActiveChatSessionId(characterId, session.id)
  return session
}

/** 角色 ID 变更时迁移会话索引（消息 key 使用全局唯一会话 ID，无需移动） */
export async function migrateChatSessionStorage(oldId: string, newId: string): Promise<void> {
  const oldLegacy = await dbGet<ChatMessage[]>(legacyChatKey(oldId))
  if (oldLegacy !== null) {
    const newLegacy = await dbGet<ChatMessage[]>(legacyChatKey(newId))
    if (newLegacy === null) await dbSet(legacyChatKey(newId), oldLegacy)
    await dbDelete(legacyChatKey(oldId))
  }

  const oldIndex = await readChatSessionIndex(oldId)
  if (!oldIndex) return
  const newIndex = (await readChatSessionIndex(newId)) || []
  const merged = [...oldIndex, ...newIndex.filter(item => !oldIndex.some(o => o.id === item.id))]
  await writeChatSessionIndex(newId, merged)
  await dbDelete(chatSessionIndexKey(oldId))
}

export async function exportChatHistory(characterId: string, sessionId?: string): Promise<string> {
  const history = await getChatHistory(characterId, sessionId)
  return history.map(msg => JSON.stringify(msg)).join('\n')
}

export async function exportChatHistoryAsText(characterId: string, sessionId?: string): Promise<string> {
  const history = await getChatHistory(characterId, sessionId)
  return history.map(msg => msg.content).join('\n')
}

export async function importChatHistory(characterId: string, content: string, sessionId?: string): Promise<number> {
  const lines = content.split('\n').filter(line => line.trim() !== '')
  const messages: ChatMessage[] = lines.map(line => JSON.parse(line))

  if (messages.length > 0) {
    await saveChatHistory(characterId, messages, sessionId)
  }

  return messages.length
}

export async function saveChatRecord(record: ChatRecord): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHATS_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(CHATS_STORE_NAME)
      const request = store.put(record)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function getChatRecord(id: string): Promise<ChatRecord | null> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHATS_STORE_NAME], 'readonly')
      const store = transaction.objectStore(CHATS_STORE_NAME)
      const request = store.get(id)

      request.onsuccess = () => resolve(request.result || null)
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function getChatRecordsByCharacter(characterId: string): Promise<ChatRecord[]> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHATS_STORE_NAME], 'readonly')
      const store = transaction.objectStore(CHATS_STORE_NAME)
      const index = store.index('characterId')
      const request = index.getAll(characterId)

      request.onsuccess = () => resolve(request.result || [])
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function deleteChatRecord(id: string): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHATS_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(CHATS_STORE_NAME)
      const request = store.delete(id)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function saveBackupRecord(record: BackupRecord): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([BACKUPS_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(BACKUPS_STORE_NAME)
      const request = store.put(record)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function getBackupRecord(id: string): Promise<BackupRecord | null> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([BACKUPS_STORE_NAME], 'readonly')
      const store = transaction.objectStore(BACKUPS_STORE_NAME)
      const request = store.get(id)

      request.onsuccess = () => resolve(request.result || null)
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function getBackupsByType(type: 'chat' | 'settings'): Promise<BackupRecord[]> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([BACKUPS_STORE_NAME], 'readonly')
      const store = transaction.objectStore(BACKUPS_STORE_NAME)
      const index = store.index('type')
      const request = index.getAll(type)

      request.onsuccess = () => resolve(request.result || [])
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export async function deleteBackupRecord(id: string): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([BACKUPS_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(BACKUPS_STORE_NAME)
      const request = store.delete(id)

      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)

      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

export {
  dbSet, dbGet, dbDelete, initDB, fileSet, fileGet, fileDelete,
  getAllKeys, getByPrefix, deleteByPrefix, getStorageUsage,
  STORE_NAME, FILES_STORE_NAME, CHATS_STORE_NAME, BACKUPS_STORE_NAME,
  CHARACTERS_STORE_NAME, characterSet, characterGet, characterDelete, characterGetAll, characterGetAllKeys, characterClear
}

function characterSet(key: string, file: Blob | File): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHARACTERS_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(CHARACTERS_STORE_NAME)
      const request = store.put(file, key)
      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)
      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function characterGet(key: string): Promise<Blob | null> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHARACTERS_STORE_NAME], 'readonly')
      const store = transaction.objectStore(CHARACTERS_STORE_NAME)
      const request = store.get(key)
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = (event) => reject((event.target as IDBRequest).error)
      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function characterDelete(key: string): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHARACTERS_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(CHARACTERS_STORE_NAME)
      const request = store.delete(key)
      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)
      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function characterGetAll(): Promise<Map<string, Blob>> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHARACTERS_STORE_NAME], 'readonly')
      const store = transaction.objectStore(CHARACTERS_STORE_NAME)
      const request = store.openCursor()
      const results = new Map<string, Blob>()
      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest).result
        if (cursor) {
          results.set(cursor.key as string, cursor.value)
          cursor.continue()
        } else {
          resolve(results)
        }
      }
      request.onerror = (event) => reject((event.target as IDBRequest).error)
      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}

function characterGetAllKeys(): Promise<string[]> {
  return getAllKeys(CHARACTERS_STORE_NAME)
}

function characterClear(): Promise<void> {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await getDB()
      const transaction = database.transaction([CHARACTERS_STORE_NAME], 'readwrite')
      const store = transaction.objectStore(CHARACTERS_STORE_NAME)
      const request = store.clear()
      request.onsuccess = () => resolve()
      request.onerror = (event) => reject((event.target as IDBRequest).error)
      transaction.onerror = (event) => reject((event.target as IDBTransaction).error)
    } catch (error) {
      reject(error)
    }
  })
}
