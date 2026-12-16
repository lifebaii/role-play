import { addOnlineFriend, isLocalFriend, type LocalFriend } from './localFriendStorage'
import { bundledCharacters } from '../bundledCharacters'

const INITIALIZED_KEY = 'role_play_default_characters_v1_initialized'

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
  if (localStorage.getItem(INITIALIZED_KEY) === 'true') return

  // 单独记录进度：一次下载失败不影响其他角色，也不重新添加用户已删除的角色。
  const results = await Promise.allSettled(bundledCharacters.map(async character => {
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
  localStorage.setItem(INITIALIZED_KEY, 'true')
}
