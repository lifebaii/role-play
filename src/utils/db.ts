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

// 索引是角色下所有会话共享的。读、改、写必须在同一个事务里完成，
// 让 IndexedDB 串行化并发更新（包括其他标签页），并在提交后才通知调用方。
// 回调里只能等待本事务的请求，否则事务可能自动提交。
async function chatTransaction<T>(
  run: (store: IDBObjectStore) => Promise<T>,
  mode: 'readonly' | 'readwrite' = 'readwrite'
): Promise<T> {
  const database = await getDB()
  const tx = database.transaction(STORE_NAME, mode)
  return new Promise<T>((resolve, reject) => {
    let result: T
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(tx.error || new Error('会话事务已中止'))
    run(tx.objectStore(STORE_NAME)).then(value => {
      result = value
    }, error => {
      reject(error)
      try { tx.abort() } catch {}
    })
  })
}

function chatGet<T>(store: IDBObjectStore, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const request = store.get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// 与 dbSet 保持一致，将 Vue 响应式对象转为调用时的可持久化快照。
function chatSnapshot<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

function newChatSession(messages: ChatMessage[], title = '', modelBinding?: ChatModelBinding): ChatSessionMeta {
  const now = Date.now()
  return {
    id: createSessionId(),
    title: title || deriveChatTitle(messages),
    createdAt: now,
    updatedAt: now,
    messageCount: messages.length,
    preview: buildChatPreview(messages),
    ...(modelBinding ? { modelBinding: chatSnapshot(modelBinding) } : {})
  }
}

async function readChatSessionIndex(store: IDBObjectStore, characterId: string, initialize = false): Promise<ChatSessionMeta[]> {
  const key = chatSessionIndexKey(characterId)
  const index = await chatGet<ChatSessionMeta[]>(store, key)
  if (Array.isArray(index)) return index.sort((a, b) => b.updatedAt - a.updatedAt)
  if (!initialize) return []

  // 首次访问时迁移旧的「一个角色一个聊天记录」数据。
  const legacy = await chatGet<ChatMessage[]>(store, legacyChatKey(characterId))
  const messages = Array.isArray(legacy) ? legacy : []
  const session = newChatSession(messages)
  store.put(messages, chatSessionMessageKey(session.id))
  store.put([session], key)
  if (legacy !== undefined) store.delete(legacyChatKey(characterId))
  return [session]
}

export async function getChatSessions(characterId: string): Promise<ChatSessionMeta[]> {
  const index = await dbGet<ChatSessionMeta[]>(chatSessionIndexKey(characterId))
  if (Array.isArray(index)) return index.sort((a, b) => b.updatedAt - a.updatedAt)
  return chatTransaction(store => readChatSessionIndex(store, characterId, true))
}

export interface ChatSessionSearchSource {
  characterId: string
  session: ChatSessionMeta
  messages: ChatMessage[]
}

/**
 * 只读遍历本地所有会话，用于对话内容搜索。
 * 不初始化或补建任何角色/会话，避免搜索操作改动用户数据。
 */
export async function getAllChatSessionsForSearch(): Promise<ChatSessionSearchSource[]> {
  const database = await getDB()
  return new Promise<ChatSessionSearchSource[]>((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME], 'readonly')
    const store = transaction.objectStore(STORE_NAME)
    const sessionIndexes = new Map<string, ChatSessionMeta[]>()
    const sessionMessages = new Map<string, ChatMessage[]>()
    const request = store.openCursor()

    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      const key = String(cursor.key)
      if (key.startsWith(CHAT_SESSION_INDEX_PREFIX)) {
        const characterId = key.slice(CHAT_SESSION_INDEX_PREFIX.length)
        if (Array.isArray(cursor.value)) sessionIndexes.set(characterId, cursor.value)
      } else if (key.startsWith(CHAT_SESSION_MESSAGE_PREFIX)) {
        const sessionId = key.slice(CHAT_SESSION_MESSAGE_PREFIX.length)
        if (Array.isArray(cursor.value)) sessionMessages.set(sessionId, cursor.value)
      }
      cursor.continue()
    }
    transaction.oncomplete = () => {
      const result: ChatSessionSearchSource[] = []
      for (const [characterId, sessions] of sessionIndexes) {
        for (const session of sessions) {
          const messages = sessionMessages.get(session.id)
          if (messages && messages.length > 0) {
            result.push({ characterId, session, messages })
          }
        }
      }
      resolve(result)
    }
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error || new Error('搜索对话读取已中止'))
  })
}

export async function createChatSession(
  characterId: string,
  messages: ChatMessage[] = [],
  title = '',
  modelBinding?: ChatModelBinding
): Promise<ChatSessionMeta> {
  const snapshot = chatSnapshot(messages)
  const session = newChatSession(snapshot, title, modelBinding)
  await chatTransaction(async store => {
    const sessions = await readChatSessionIndex(store, characterId, true)
    store.put(snapshot, chatSessionMessageKey(session.id))
    store.put([session, ...sessions], chatSessionIndexKey(characterId))
  })
  setActiveChatSessionId(characterId, session.id)
  return session
}

async function resolveChatSession(store: IDBObjectStore, characterId: string, sessionId?: string) {
  // 只有未指定会话的旧接口允许初始化或回退；迟到的后台写入不能重建已删除的会话。
  const sessions = await readChatSessionIndex(store, characterId, !sessionId)
  if (sessionId) return { sessions, session: sessions.find(s => s.id === sessionId) }
  if (!sessions.length) {
    const session = newChatSession([])
    sessions.push(session)
    store.put([], chatSessionMessageKey(session.id))
    store.put(sessions, chatSessionIndexKey(characterId))
  }
  const active = getActiveChatSessionId(characterId)
  return { sessions, session: sessions.find(s => s.id === active) || sessions[0] }
}

async function readChatSession(characterId: string, sessionId?: string): Promise<ChatSessionDetail | null> {
  return chatTransaction(async store => {
    const { session } = await resolveChatSession(store, characterId, sessionId)
    if (!session) return null
    const messages = await chatGet<ChatMessage[]>(store, chatSessionMessageKey(session.id))
    return { session, messages: Array.isArray(messages) ? messages : [] }
  }, sessionId ? 'readonly' : 'readwrite')
}

export async function getChatSession(characterId: string, sessionId: string): Promise<ChatSessionDetail | null> {
  return sessionId ? readChatSession(characterId, sessionId) : null
}

export async function getChatHistory(characterId: string, sessionId?: string): Promise<ChatMessage[]> {
  const active = getActiveChatSessionId(characterId)
  const detail = await readChatSession(characterId, sessionId)
  if (!sessionId && detail && active !== detail.session.id && active === getActiveChatSessionId(characterId)) {
    setActiveChatSessionId(characterId, detail.session.id)
  }
  return detail?.messages || []
}

export async function saveChatHistory(characterId: string, messages: ChatMessage[], sessionId?: string): Promise<void> {
  const snapshot = chatSnapshot(messages)
  await chatTransaction(async store => {
    const { sessions, session } = await resolveChatSession(store, characterId, sessionId)
    if (!session) return
    session.title ||= deriveChatTitle(snapshot)
    session.updatedAt = Date.now()
    session.messageCount = snapshot.length
    session.preview = buildChatPreview(snapshot)
    store.put(snapshot, chatSessionMessageKey(session.id))
    store.put(sessions, chatSessionIndexKey(characterId))
  })
}

export async function clearChatHistory(characterId: string, sessionId?: string): Promise<void> {
  await saveChatHistory(characterId, [], sessionId)
}

async function updateChatSessionMeta(characterId: string, sessionId: string, update: (session: ChatSessionMeta) => void) {
  await chatTransaction(async store => {
    const sessions = await readChatSessionIndex(store, characterId)
    const session = sessions.find(s => s.id === sessionId)
    if (!session) return
    update(session)
    store.put(sessions, chatSessionIndexKey(characterId))
  })
}

export async function renameChatSession(characterId: string, sessionId: string, title: string): Promise<void> {
  await updateChatSessionMeta(characterId, sessionId, session => { session.title = title.trim() })
}

export async function updateChatSessionModelBinding(
  characterId: string,
  sessionId: string,
  modelBinding: ChatModelBinding | undefined
): Promise<void> {
  const snapshot = modelBinding && chatSnapshot(modelBinding)
  await updateChatSessionMeta(characterId, sessionId, session => {
    if (snapshot) session.modelBinding = snapshot
    else delete session.modelBinding
  })
}

export async function duplicateChatSession(
  characterId: string,
  sessionId: string,
  title?: string
): Promise<ChatSessionMeta | null> {
  const copy = await chatTransaction(async store => {
    const sessions = await readChatSessionIndex(store, characterId)
    const source = sessions.find(s => s.id === sessionId)
    if (!source) return null
    const history = await chatGet<ChatMessage[]>(store, chatSessionMessageKey(sessionId))
    const messages = Array.isArray(history) ? history : []
    const session = newChatSession(messages, title ?? source.title, source.modelBinding)
    store.put(messages, chatSessionMessageKey(session.id))
    store.put([session, ...sessions], chatSessionIndexKey(characterId))
    return session
  })
  if (copy) setActiveChatSessionId(characterId, copy.id)
  return copy
}

export async function deleteChatSession(characterId: string, sessionId: string): Promise<ChatSessionMeta[]> {
  const remaining = await chatTransaction(async store => {
    const sessions = await readChatSessionIndex(store, characterId)
    const remaining = sessions.filter(s => s.id !== sessionId)
    if (remaining.length !== sessions.length) {
      store.delete(chatSessionMessageKey(sessionId))
      store.put(remaining, chatSessionIndexKey(characterId))
    }
    return remaining
  })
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

async function removeSessionMessages(store: IDBObjectStore, characterId: string) {
  const sessions = await readChatSessionIndex(store, characterId)
  for (const session of sessions) store.delete(chatSessionMessageKey(session.id))
  store.delete(legacyChatKey(characterId))
}

export async function clearAllChatSessions(characterId: string): Promise<void> {
  await chatTransaction(async store => {
    await removeSessionMessages(store, characterId)
    store.delete(chatSessionIndexKey(characterId))
  })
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
  const snapshot = chatSnapshot(messages)
  const session = newChatSession(snapshot, '', modelBinding)
  await chatTransaction(async store => {
    await removeSessionMessages(store, characterId)
    store.put(snapshot, chatSessionMessageKey(session.id))
    store.put([session], chatSessionIndexKey(characterId))
  })
  setActiveChatSessionId(characterId, session.id)
  return session
}

/** 角色 ID 变更时迁移会话索引（消息 key 使用全局唯一会话 ID，无需移动） */
export async function migrateChatSessionStorage(oldId: string, newId: string): Promise<void> {
  if (oldId === newId) return
  await chatTransaction(async store => {
    const oldLegacy = await chatGet<ChatMessage[]>(store, legacyChatKey(oldId))
    if (oldLegacy != null) {
      const newLegacy = await chatGet<ChatMessage[]>(store, legacyChatKey(newId))
      if (newLegacy == null) store.put(oldLegacy, legacyChatKey(newId))
      store.delete(legacyChatKey(oldId))
    }

    const oldIndex = await chatGet<ChatSessionMeta[]>(store, chatSessionIndexKey(oldId))
    if (!Array.isArray(oldIndex)) return
    const newIndex = await readChatSessionIndex(store, newId)
    const merged = [...oldIndex, ...newIndex.filter(item => !oldIndex.some(o => o.id === item.id))]
    store.put(merged, chatSessionIndexKey(newId))
    store.delete(chatSessionIndexKey(oldId))
  })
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
