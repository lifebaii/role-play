import { addOnlineFriend, isLocalFriend, type LocalFriend } from './localFriendStorage'
import { bundledCharacters } from '../bundledCharacters'

const INITIALIZED_KEY = 'role_play_default_characters_v1_initialized'
const BUNDLED_DEFAULTS_VERSION_KEY = 'role_play_bundled_characters_version'
const BUNDLED_DEFAULTS_VERSION = Math.max(...bundledCharacters.map(character => character.since))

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

export async function initializeDefaultCharacters(onAdded: (friend: LocalFriend) => void): Promise<void> {
  const initialized = localStorage.getItem(INITIALIZED_KEY) === 'true'
  // 旧版本只记录了总初始化标记；升级时把它视为第 1 版，避免重新添加旧默认角色。
  const installedVersion = initialized
    ? Math.max(1, Number(localStorage.getItem(BUNDLED_DEFAULTS_VERSION_KEY)) || 1)
    : 0
  const pendingCharacters = bundledCharacters.filter(character => !initialized || character.since > installedVersion)
  if (!pendingCharacters.length) return

  // 单独记录进度：一次下载失败不影响其他角色，也不重新添加用户已删除的角色。
  const results = await Promise.allSettled(pendingCharacters.map(async character => {
    const key = `${INITIALIZED_KEY}:${character.id}`
    if (localStorage.getItem(key)) return
    if (!await isLocalFriend(character.id)) {
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 15000)
      const image = import.meta.env.PROD ? `avatars/${character.id}.webp` : character.image
      try {
        const [card, avatar] = await Promise.all([
          fetchRequired(resolvePublicAsset(character.json), controller.signal).then(r => r.json()),
          fetchRequired(resolvePublicAsset(image), controller.signal).then(r => r.blob()).then(blobToDataUrl),
        ])
        const data = card?.data || card
        if (!data?.name) throw new Error(`默认角色缺少名称：${character.json}`)
        const friend = await addOnlineFriend({ ...card, data: { ...data, avatar } }, character.id, 'import')
        onAdded(friend)
      } finally {
        clearTimeout(timeout)
        controller.abort()
      }
    }
    localStorage.setItem(key, 'true')
  }))
  const failed = results.find(result => result.status === 'rejected')
  if (failed?.status === 'rejected') throw failed.reason
  if (!initialized) localStorage.setItem(INITIALIZED_KEY, 'true')
  localStorage.setItem(BUNDLED_DEFAULTS_VERSION_KEY, String(BUNDLED_DEFAULTS_VERSION))
}
