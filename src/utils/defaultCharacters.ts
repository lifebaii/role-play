import { addOnlineFriend, getLocalFriend, isLocalFriend, updateLocalFriendData, type LocalFriend } from './localFriendStorage'
import { bundledCharacters } from '../bundledCharacters'
import { getChatSession, getChatSessions, saveChatHistory } from '@/utils/db'

const INITIALIZED_KEY = 'role_play_default_characters_v1_initialized'
const BUNDLED_DEFAULTS_VERSION_KEY = 'role_play_bundled_characters_version'
const BUNDLED_DEFAULTS_VERSION = Math.max(...bundledCharacters.map(character => character.since))
const BUNDLED_CARD_REVISION_PREFIX = 'role_play_bundled_card_revision:'
const BUNDLED_CARD_HASH_PREFIX = 'role_play_bundled_card_hash:'
const BUNDLED_CARD_BACKUP_PREFIX = 'role_play_bundled_card_backup:'

function resolvePublicAsset(path: string) {
  return new URL(path, document.baseURI).toString()
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('读取角色图片失败'))
    reader.readAsDataURL(blob)
  })
}

async function fetchRequired(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`加载默认角色资源失败：${response.status} ${url}`)
  return response
}

function bundledContentHash(characterData: any): string {
  const { avatar: _avatar, ...content } = characterData || {}
  const text = JSON.stringify(content)
  let hash = 2166136261 >>> 0
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return `${hash.toString(16).padStart(8, '0')}-${text.length}`
}

function rememberBundledFingerprint(character: { id: string; revision?: number }, content: any) {
  if (character.revision === undefined) return
  localStorage.setItem(`${BUNDLED_CARD_REVISION_PREFIX}${character.id}`, String(character.revision))
  localStorage.setItem(`${BUNDLED_CARD_HASH_PREFIX}${character.id}`, bundledContentHash(content))
}

function matchesLegacyRepair(character: { legacyRepairs?: readonly { requiredRegexNames: readonly string[]; requiredFirstMesSnippets: readonly string[] }[] }, content: any): boolean {
  if (!character.legacyRepairs?.length) return false
  const scripts = content?.extensions?.regex_scripts || []
  const scriptNames = scripts.map((script: any) => script.name || script.scriptName)
  const firstMes = typeof content?.first_mes === 'string' ? content.first_mes : ''
  return character.legacyRepairs.some(marker =>
    marker.requiredRegexNames.every(name => scriptNames.includes(name))
    && marker.requiredFirstMesSnippets.every(snippet => firstMes.includes(snippet))
  )
}

async function fetchBundledCard(json: string, signal: AbortSignal): Promise<any> {
  const card = await fetchRequired(resolvePublicAsset(json), signal).then(r => r.json())
  const data = card?.data || card
  if (!data?.name) throw new Error(`默认角色缺少名称：${json}`)
  return { card, data }
}

// 只更新还没开始聊天的空会话开场白；已经产生对话的存档不改写。
async function refreshUntouchedGreeting(characterId: string, oldGreeting: string, newGreeting: string) {
  if (!oldGreeting || !newGreeting || oldGreeting === newGreeting) return
  const sessions = await getChatSessions(characterId)
  for (const session of sessions) {
    const detail = await getChatSession(characterId, session.id)
    if (!detail || detail.messages.length !== 1) continue
    const message = detail.messages[0]
    if (message.role !== 'assistant' || message.content !== oldGreeting) continue
    await saveChatHistory(characterId, [{ ...message, content: newGreeting }], session.id)
  }
}

export async function initializeDefaultCharacters(onAdded: (friend: LocalFriend) => void): Promise<void> {
  const initialized = localStorage.getItem(INITIALIZED_KEY) === 'true'
  // 旧版本只记录了总初始化标记；升级时把它视为第 1 版，避免重新添加旧默认角色。
  const installedVersion = initialized
    ? Math.max(1, Number(localStorage.getItem(BUNDLED_DEFAULTS_VERSION_KEY)) || 1)
    : 0
  const pendingCharacters = bundledCharacters.filter(character => !initialized || character.since > installedVersion)
  const updateCharacters = bundledCharacters.filter(character =>
    character.revision !== undefined
    && (
      Boolean(character.legacyRepairs?.length)
      || Number(localStorage.getItem(`${BUNDLED_CARD_REVISION_PREFIX}${character.id}`) || 0) < character.revision
    )
  )
  if (!pendingCharacters.length && !updateCharacters.length) return

  // 单独记录进度：一次下载失败不影响其他角色，也不重新添加用户已删除的角色。
  const installs = pendingCharacters.map(async character => {
    const key = `${INITIALIZED_KEY}:${character.id}`
    if (localStorage.getItem(key)) return
    if (!await isLocalFriend(character.id)) {
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 15000)
      const image = import.meta.env.PROD ? `avatars/${character.id}.webp` : character.image
      try {
        const [{ card, data }, avatar] = await Promise.all([
          fetchBundledCard(character.json, controller.signal),
          fetchRequired(resolvePublicAsset(image), controller.signal).then(r => r.blob()).then(blobToDataUrl),
        ])
        const friend = await addOnlineFriend({ ...card, data: { ...data, avatar } }, character.id, 'import')
        onAdded(friend)
        rememberBundledFingerprint(character, data)
      } finally {
        clearTimeout(timeout)
        controller.abort()
      }
    }
    localStorage.setItem(key, 'true')
  })

  const updates = updateCharacters.map(async character => {
    if (character.revision === undefined) return
    const targetRevision = character.revision
    const id = character.id
    const current = await getLocalFriend(id)
    if (!current) return
    const currentData = current.data || current
    const currentHash = bundledContentHash(currentData)
    const lastHash = localStorage.getItem(`${BUNDLED_CARD_HASH_PREFIX}${id}`)
    const legacyRepair = matchesLegacyRepair(character, currentData)
    const storedRevision = Number(localStorage.getItem(`${BUNDLED_CARD_REVISION_PREFIX}${id}`) || 0)
    if (!legacyRepair && storedRevision >= targetRevision) return
    const matchesBundled = legacyRepair || (lastHash
      ? currentHash === lastHash
      : (character.legacyHashes || []).includes(currentHash))
    if (!matchesBundled) {
      // 用户改过这张卡，不用内置版本覆盖；只记下当前修订，避免反复检查。
      localStorage.setItem(`${BUNDLED_CARD_REVISION_PREFIX}${id}`, String(targetRevision))
      return
    }
    if (legacyRepair) {
      try {
        localStorage.setItem(`${BUNDLED_CARD_BACKUP_PREFIX}${id}`, JSON.stringify(currentData))
      } catch {
        // 备份失败不阻止升级
      }
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      const { data } = await fetchBundledCard(character.json, controller.signal)
      const updatedData = { ...data, avatar: currentData.avatar || data.avatar || '' }
      const updated = await updateLocalFriendData(id, updatedData)
      if (!updated) throw new Error(`更新默认角色失败：${character.json}`)
      await refreshUntouchedGreeting(id, currentData.first_mes || '', data.first_mes || '')
      onAdded(updated)
      rememberBundledFingerprint(character, data)
    } finally {
      clearTimeout(timeout)
      controller.abort()
    }
  })

  const results = await Promise.allSettled([...installs, ...updates])
  const failed = results.find(result => result.status === 'rejected')
  if (failed?.status === 'rejected') throw failed.reason
  if (!initialized) localStorage.setItem(INITIALIZED_KEY, 'true')
  localStorage.setItem(BUNDLED_DEFAULTS_VERSION_KEY, String(BUNDLED_DEFAULTS_VERSION))
}
