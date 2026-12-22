import { getAllChatSessionsForSearch } from '@/utils/db'

export interface SearchCharacter {
  id: string
  name: string
}

interface SearchableMessage {
  id: string
  index: number
  role: string
  text: string
  textLower: string
}

export interface LoadedSearchSession {
  characterId: string
  characterName: string
  sessionId: string
  sessionTitle: string
  updatedAt: number
  messages: SearchableMessage[]
}

export interface ChatSearchResult {
  key: string
  characterId: string
  characterName: string
  sessionId: string
  sessionTitle: string
  messageId: string
  messageIndex: number
  role: string
  before: string
  match: string
  after: string
  updatedAt: number
}

export interface ChatSearchOutput {
  results: ChatSearchResult[]
  total: number
  truncated: boolean
}

export function normalizeMessageText(content: string, userName = ''): string {
  let text = String(content || '')
  text = text.replace(/\{\{user\}\}/gi, userName)
  text = text.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
  text = text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
  text = text.replace(/<(cot|think)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  text = text.replace(/<[^>]+>/g, ' ')
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
  return text.replace(/\s+/g, ' ').trim()
}

export async function loadSearchSessions(
  characters: SearchCharacter[],
  userName = ''
): Promise<LoadedSearchSession[]> {
  const names = new Map(characters.map(character => [character.id, character.name]))
  const sources = await getAllChatSessionsForSearch()
  return sources
    .filter(source => names.has(source.characterId))
    .sort((a, b) => (b.session.updatedAt || 0) - (a.session.updatedAt || 0))
    .map(source => ({
      characterId: source.characterId,
      characterName: names.get(source.characterId) || '',
      sessionId: source.session.id,
      sessionTitle: source.session.title || '',
      updatedAt: source.session.updatedAt || 0,
      messages: source.messages
        .map((message, index) => {
          if (message.role !== 'user' && message.role !== 'assistant') return null
          const text = normalizeMessageText(message.content, userName)
          if (!text) return null
          return {
            id: message.id,
            index,
            role: message.role,
            text,
            textLower: text.toLocaleLowerCase(),
          }
        })
        .filter((message): message is SearchableMessage => !!message),
    }))
    .filter(session => session.messages.length > 0)
}

export function searchLoadedSessions(
  sessions: LoadedSearchSession[],
  rawQuery: string,
  options: {
    scope?: 'all' | 'current'
    currentCharacterId?: string
    currentSessionId?: string
    limit?: number
  } = {}
): ChatSearchOutput {
  const query = rawQuery.trim()
  if (!query) return { results: [], total: 0, truncated: false }
  const needle = query.toLocaleLowerCase()
  const limit = options.limit ?? 120
  const currentOnly = options.scope === 'current'
  const results: ChatSearchResult[] = []
  let total = 0

  for (const session of sessions) {
    if (currentOnly && (session.characterId !== options.currentCharacterId || session.sessionId !== options.currentSessionId)) {
      continue
    }
    for (let i = session.messages.length - 1; i >= 0; i--) {
      const message = session.messages[i]
      const index = message.textLower.indexOf(needle)
      if (index < 0) continue
      total += 1
      if (results.length >= limit) continue

      const start = Math.max(0, index - 34)
      const end = Math.min(message.text.length, index + needle.length + 72)
      const before = (start > 0 ? '…' : '') + message.text.slice(start, index)
      const match = message.text.slice(index, index + needle.length)
      const after = message.text.slice(index + needle.length, end) + (end < message.text.length ? '…' : '')
      results.push({
        key: `${session.characterId}:${session.sessionId}:${message.id}:${message.index}`,
        characterId: session.characterId,
        characterName: session.characterName,
        sessionId: session.sessionId,
        sessionTitle: session.sessionTitle,
        messageId: message.id,
        messageIndex: message.index,
        role: message.role,
        before,
        match,
        after,
        updatedAt: session.updatedAt,
      })
    }
  }

  return { results, total, truncated: total > results.length }
}
