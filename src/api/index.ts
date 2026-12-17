const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api'
import { eventBus } from '@/utils/eventBus'
import { compressBody } from '@/utils/gzipRequest'
import { debugPrintFile } from '@/utils/debugCharacterFile'
import { assertBackendEnabled } from '@/utils/backendMode'

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: any
  headers?: Record<string, string>
  params?: Record<string, string>
}

function createRequest(tokenSource: 'user-only' | 'user-first' | 'admin-only') {
  return async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    assertBackendEnabled()
    const { method = 'GET', body, headers = {}, params } = options

    let token
    if (tokenSource === 'admin-only') {
      token = localStorage.getItem('admin_token')
    } else if (tokenSource === 'user-only') {
      // user-only：只使用 user_token
      token = localStorage.getItem('user_token')
    } else {
      // user-first：优先使用 user_token
      token = localStorage.getItem('user_token')
      if (!token) {
        token = localStorage.getItem('admin_token')
      }
    }
    
    const config: RequestInit = {
      method,
      headers: {}
    }

    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`
    }

    // 只有当 body 不是 FormData 时才设置 Content-Type
    if (!(body instanceof FormData)) {
      Object.assign(config.headers, headers)
      
      if (body && method !== 'GET') {
        const compressed = compressBody(body)
        config.headers['Content-Type'] = compressed.headers['Content-Type']
        if (compressed.compressed) {
          config.headers['Content-Encoding'] = 'gzip'
        }
        config.body = compressed.body
      } else {
        config.headers['Content-Type'] = 'application/json'
      }
    } else {
      // 如果是 FormData，直接使用，不设置 Content-Type，让浏览器自动设置
      // 合并用户自定义 headers（除了 Content-Type）
      Object.assign(config.headers, headers)
      config.body = body
    }

    let url = `${API_BASE}${path}`
    if (params && Object.keys(params).length > 0) {
      const searchParams = new URLSearchParams()
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.append(key, value)
        }
      })
      url += `?${searchParams.toString()}`
    }

    // 开发模式下打印请求日志
    if (import.meta.env.DEV) {
      console.log(`[API Request] ${method} ${url}`, { body, params, tokenSource })
    }

    const response = await fetch(url, config)

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }))
      const errorMessage = error.error || `HTTP ${response.status}`
      
      // 开发模式下打印错误响应
      if (import.meta.env.DEV) {
        console.error(`[API Error] ${method} ${url}`, { status: response.status, error })
      }
      
      // 检查是否是 /auth/verify 接口
      const isVerifyEndpoint = path === '/auth/verify' || path === '/admin/verify'
      
      if (response.status === 401) {
        const errorCode = error.code || ''
        
        if (errorCode === 'TOKEN_MISSING' || errorCode === 'TOKEN_INVALID' || 
            errorCode === 'TOKEN_INVALID_ROLE' || errorCode === 'TOKEN_INVALID_USER' ||
            errorCode === 'USER_NOT_FOUND') {
          console.log('[API] 401 Unauthorized, logging out')
          if (tokenSource === 'admin-only') {
            localStorage.removeItem('admin_token')
            eventBus.emit('admin-logout')
          } else {
            localStorage.removeItem('user_token')
            localStorage.removeItem('user_data')
            eventBus.emit('user-logout')
          }
          eventBus.emit('auth-error', { type: tokenSource, message: '登录已过期，请重新登录' })
        }
      } else if (!isVerifyEndpoint) {
        // 只有不是 /auth/verify 接口的其他错误才发出 api-error 事件
        eventBus.emit('api-error', { status: response.status, message: errorMessage })
      }
      
      throw new Error(errorMessage)
    }

    const data = await response.json()
    
    // 开发模式下打印响应数据
    if (import.meta.env.DEV) {
      console.log(`[API Response] ${method} ${url}`, data)
    }

    return data
  }
}

const request = createRequest('user-only')
const adminOnlyRequest = createRequest('admin-only')

export const api = {
  get: <T>(path: string, params?: Record<string, string>) => request<T>(path, { params }),
  post: <T>(path: string, body: any) => request<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body: any) => request<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  getRaw: async (path: string, params?: Record<string, string>): Promise<{ blob: Blob; contentType: string }> => {
    assertBackendEnabled()
    let token = localStorage.getItem('user_token')
    if (!token) {
      token = localStorage.getItem('admin_token')
    }
    
    let url = `${API_BASE}${path}`
    const allParams = { ...params }
    // 添加时间戳禁用缓存
    allParams.t = Date.now().toString()
    
    const searchParams = new URLSearchParams()
    Object.entries(allParams).forEach(([key, value]) => searchParams.append(key, value))
    url += `?${searchParams.toString()}`
    
    // 开发模式下打印请求日志
    if (import.meta.env.DEV) {
      console.log(`[API Request] GET ${url}`, { params })
    }
    
    const response = await fetch(url, {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    })
    
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }))
      const errorMessage = error.error || `HTTP ${response.status}`
      
      // 开发模式下打印错误响应
      if (import.meta.env.DEV) {
        console.error(`[API Error] GET ${url}`, { status: response.status, error })
      }
      
      if (response.status === 401) {
        const errorCode = error.code || ''
        
        if (errorCode === 'TOKEN_MISSING' || errorCode === 'TOKEN_INVALID' || 
            errorCode === 'TOKEN_INVALID_ROLE' || errorCode === 'TOKEN_INVALID_USER' ||
            errorCode === 'USER_NOT_FOUND') {
          localStorage.removeItem('user_token')
          localStorage.removeItem('user_data')
          eventBus.emit('user-logout')
          eventBus.emit('auth-error', { type: 'user-only', message: '登录已过期，请重新登录' })
        }
      } else {
        eventBus.emit('api-error', { status: response.status, message: errorMessage })
      }
      throw new Error(errorMessage)
    }
    
    const contentType = response.headers.get('Content-Type') || 'application/octet-stream'
    const blob = await response.blob()
    
    // 开发模式下打印响应日志
    if (import.meta.env.DEV) {
      console.log(`[API Response] GET ${url}`, { contentType, blobSize: blob.size })
    }
    
    return { blob, contentType }
  }
}

export const adminApiClient = {
  get: <T>(path: string, params?: Record<string, string>) => adminOnlyRequest<T>(path, { params }),
  post: <T>(path: string, body: any) => adminOnlyRequest<T>(path, { method: 'POST', body }),
  postForm: <T>(path: string, body: FormData) => adminOnlyRequest<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body: any) => adminOnlyRequest<T>(path, { method: 'PUT', body }),
  putForm: <T>(path: string, body: FormData) => adminOnlyRequest<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string, body?: any) => adminOnlyRequest<T>(path, { method: 'DELETE', body }),
  
  // 文件系统相关 API
  createFile: <T>(path: string, content?: string) => 
    adminOnlyRequest<T>('/admin/filesystem/create-file', { 
      method: 'POST', 
      body: { path, content: content || '' } 
    }),
  
  createFolder: <T>(path: string) => 
    adminOnlyRequest<T>('/admin/filesystem/create-folder', { 
      method: 'POST', 
      body: { path } 
    }),
  
  deleteFile: <T>(path: string) => 
    adminOnlyRequest<T>('/admin/filesystem', { 
      method: 'DELETE', 
      body: { path } 
    }),
  
  renameFile: <T>(oldPath: string, newPath: string) => 
    adminOnlyRequest<T>('/admin/filesystem/rename', { 
      method: 'PUT', 
      body: { oldPath, newPath } 
    }),
  
  copyFile: <T>(sourcePath: string, destinationPath: string) => 
    adminOnlyRequest<T>('/admin/filesystem/copy', { 
      method: 'POST', 
      body: { sourcePath, destinationPath } 
    }),
  
  moveFile: <T>(sourcePath: string, destinationPath: string) => 
    adminOnlyRequest<T>('/admin/filesystem/move', { 
      method: 'POST', 
      body: { sourcePath, destinationPath } 
    }),
  
  getFileAttributes: <T>(path: string) => 
    adminOnlyRequest<T>('/admin/filesystem/attributes', { 
      params: { path } 
    }),
  
  // 文件夹统计相关
  getFolderSize: <T>(path: string) => 
    adminOnlyRequest<T>('/admin/filesystem/folder-size', { 
      method: 'POST', 
      body: { path } 
    }),
  
  getFolderCount: <T>(path: string) => 
    adminOnlyRequest<T>('/admin/filesystem/folder-count', { 
      method: 'POST', 
      body: { path } 
    }),
  
  // 批量操作相关
  batchDelete: <T>(paths: string[]) => 
    adminOnlyRequest<T>('/admin/filesystem/batch-delete', { 
      method: 'POST', 
      body: { paths } 
    }),
  
  batchCopy: <T>(paths: string[], destinationPath: string) => 
    adminOnlyRequest<T>('/admin/filesystem/batch-copy', { 
      method: 'POST', 
      body: { paths, destinationPath } 
    }),
  
  batchMove: <T>(paths: string[], destinationPath: string) => 
    adminOnlyRequest<T>('/admin/filesystem/batch-move', { 
      method: 'POST', 
      body: { paths, destinationPath } 
    }),

  execCommand: <T>(command: string, path: string) => 
    adminOnlyRequest<T>('/admin/filesystem/exec', { 
      method: 'POST', 
      body: { command, path } 
    })
}

export interface CharacterData {
  name: string
  description: string
  avatar?: string
  first_mes?: string
  personality?: string
  scenario?: string
  examples?: string
  system_prompt?: string
  post_history_instructions?: string
  character_book?: {
    entries: WorldInfo[]
  }
  regex_scripts?: RegexScript[]
  temperature?: number
  model_override?: string
  alternate_greetings?: string[]
  tags?: string[]
  creator?: string
  creator_notes?: string
  character_version?: string
  extensions?: {
    talkativeness?: string
    fav?: boolean
    avatar_prompt?: string
    world?: string
    depth_prompt?: {
      prompt?: string
      depth?: number
      role?: string
    }
  }
}

export interface RolePlayMeta {
  id: string
  createdAt: number
  updatedAt: number
  shared?: boolean
  userId?: string
  originalUserId?: string
  likeCount?: number
  liked?: boolean
  isFriend?: boolean
}

export interface Character {
  spec?: string
  spec_version?: string
  data?: CharacterData
  role_play?: RolePlayMeta
  
  // 兼容旧格式的字段
  id?: string
  name?: string
  description?: string
  avatar?: string
  first_mes?: string
  personality?: string
  scenario?: string
  examples?: string
  system_prompt?: string
  post_history_instructions?: string
  world_info?: WorldInfo[]
  character_book?: {
    entries: WorldInfo[]
  }
  regex_scripts?: RegexScript[]
  temperature?: number
  model_override?: string
  global_world_info?: WorldInfo[]
  global_regex?: RegexScript[]
  global_presets?: Preset[]
  alternate_greetings?: string[]
  tags?: string[]
  creator?: string
  creator_notes?: string
  character_version?: string
  spec?: string
  spec_version?: number
  createdAt?: number
  userId?: string
  shared?: boolean
  originalUserId?: string
  likeCount?: number
  liked?: boolean
  isFriend?: boolean
  isOfficial?: boolean
}

export interface WorldInfo {
  keys: string[]
  content: string
  enabled: boolean
  comment?: string
  position?: string
  depth?: number
  order?: number
  useRegex?: boolean
  matchWholeWords?: boolean
  caseSensitive?: boolean
  scanDepth?: number
  probability?: number
  useProbability?: boolean
  selectiveLogic?: number
  secondary_keys?: string[]
  group?: string
  groupWeight?: number
  constant?: boolean
  preferential?: boolean
  sticky?: number
  cooldown?: number
  delay?: number
}

export interface Preset {
  name: string
  prompt: string
  enabled: boolean
}

export interface OptimizationPreset {
  name: string
  system_prompt: string
  model_id?: string
}

export interface Message {
  role: 'user' | 'assistant' | 'system'
  name?: string
  content: string
  shouldAnimate?: boolean
  isSelf?: boolean
  avatar?: string
  isGreeting?: boolean
  reasoning?: string
}

export interface Model {
  id: string;
  name: string;
  provider: string;
  api_key: string;
  api_url: string;
  default_model: string;
  is_default: boolean;
  available_models?: { id: string; name: string }[];
  selected_models?: string[];
}

// 自定义模型配置（前端存储，传给后端）
export interface CustomModelConfig {
  provider: 'openai' | 'anthropic' | string;
  api_key: string;
  api_url: string;
  default_model: string;
}

export interface CharactersResponse {
  characters: Character[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface ImportResult {
  success: boolean
  imported: number
  failed: number
  characters: Character[]
  failedFiles?: Array<{
    filename: string
    error: string
  }>
}

export interface DeleteResult {
  success: boolean
  source: 'hf' | 'local'
  warning?: string
}

export interface UpdateResult extends Character {
  _updateMeta?: {
    source: 'hf' | 'local'
    warning?: string
  }
}

export interface Comment {
  id: string
  content: string
  createdAt: string
  isOwner: boolean
  anonymousId: string
}

export const charactersApi = {
  list: async () => {
    const response = await api.get<CharactersResponse>('/characters')
    return response.characters
  },
  listAdmin: async (params?: { source?: 'admin' | 'user'; page?: number; pageSize?: number; search?: string; sortBy?: string; shared?: boolean | string }) => {
    const response = await adminApiClient.get<CharactersResponse>('/characters', params);
    return response;
  },
  search: (params?: { search?: string; page?: number; pageSize?: number }) => 
    api.get<CharactersResponse>('/characters', params),
  searchAdmin: (params?: { search?: string; page?: number; pageSize?: number; source?: 'admin' | 'user'; sortBy?: string; shared?: boolean | string }) => 
    adminApiClient.get<CharactersResponse>('/characters', params),
  getAll: (params?: { search?: string; page?: number; pageSize?: number; userId?: string; friendIds?: string }) => 
    api.get<CharactersResponse>('/characters/all', params),
  getAllAdmin: (params?: { search?: string; page?: number; pageSize?: number; userId?: string; friendIds?: string }) => 
    adminApiClient.get<CharactersResponse>('/characters/all', params),
  get: (id: string) => api.get<Character>(`/characters/${id}`),
  getRaw: (id: string) => api.getRaw(`/characters/${id}/raw`),
  getAdmin: (id: string) => adminApiClient.get<Character>(`/characters/${id}`),
  create: (data: Partial<Character>) => adminApiClient.post<Character>('/characters', data),
  update: (id: string, data: Partial<Character>) => adminApiClient.put<Character>(`/characters/${id}`, data),
  updateShared: (id: string, shared: boolean) => 
    adminApiClient.put<{ success: boolean; shared: boolean; character?: Character }>(`/characters/${id}/shared`, { shared }),
  toggleShared: (id: string, shared: boolean) => 
    adminApiClient.put<{ success: boolean; shared: boolean; character?: Character }>(`/characters/${id}/shared`, { shared }),
  delete: (id: string) => adminApiClient.delete<DeleteResult>(`/characters/${id}`),
  batchDelete: (ids: string[]) => adminApiClient.delete<{ success: boolean; deleted: number; failed: Array<{ id: string; error: string }>; warnings: string[] }>('/characters/batch', { ids }),
  batchUpdate: (ids: string[]) => adminApiClient.post<{ success: boolean; results: any[]; successCount: number; totalCount: number }>('/characters/batch/update', { ids }),
  batchUpdateShared: (ids: string[], shared: boolean) => adminApiClient.put<{ success: boolean; updated: number; failed: Array<{ id: string; error: string }> }>('/characters/batch/shared', { ids, shared }),
  import: (data: any) => adminApiClient.post('/characters/import', data),
  importFiles: async (files: File[], id?: string, share?: boolean): Promise<ImportResult> => {
    for (const file of files) {
      await debugPrintFile(file, 'importFiles 接口调用')
    }
    
    const formData = new FormData();
    files.forEach((file, index) => {
      formData.append(`file_${index}`, file);
    });
    
    if (id) {
      formData.append('id', id);
    }
    
    if (share !== undefined) {
      formData.append('share', share.toString());
    }
    
    return api.post('/characters/import-files', formData);
  },
  importFilesAdmin: async (files: File[], id?: string, share?: boolean): Promise<ImportResult> => {
    for (const file of files) {
      await debugPrintFile(file, 'importFilesAdmin 接口调用')
    }
    
    const formData = new FormData();
    files.forEach((file, index) => {
      formData.append(`file_${index}`, file);
    });
    
    if (id) {
      formData.append('id', id);
    }
    
    if (share !== undefined) {
      formData.append('share', share.toString());
    }
    
    return adminApiClient.postForm('/characters/import-files', formData);
  },
  updateOrder: (ids: string[]) => adminApiClient.put('/characters/order', { ids }),
  uploadCharacterImage: (id: string, file: File | Blob, characterData?: any) => {
    const formData = new FormData();
    formData.append('image', file);
    if (characterData) {
      formData.append('characterData', JSON.stringify(characterData));
    }
    return adminApiClient.putForm<Character>(`/characters/${id}/image`, formData);
  },
  updateCharacterFile: (id: string, file: Blob, filename: string) => {
    const formData = new FormData();
    formData.append('file', file, filename);
    return adminApiClient.putForm<Character>(`/characters/${id}/file`, formData);
  },
  getUserCharacter: (userId: string, charId: string) => api.get<Character>(`/characters/user/${userId}/${charId}`),
  createUserCharacter: (userId: string, character: Partial<Character>) => 
    api.post<Character>('/characters/user', { userId, character }),
  updateUserCharacter: (userId: string, charId: string, data: Partial<Character>) => 
    api.put<Character>(`/characters/user/${userId}/${charId}`, data),
  updateUserCharacterData: (userId: string, charId: string, data: Partial<Character>) => 
    api.put<Character>(`/characters/user/${userId}/${charId}/data`, data),
  updateUserCharacterShared: (userId: string, charId: string, shared: boolean) => 
    api.put<{ success: boolean; shared: boolean }>(`/characters/user/${userId}/${charId}/shared`, { shared }),
  deleteUserCharacter: (charId: string) => api.delete(`/characters/${charId}`),
  importUserCharacters: (userId: string, characters: any[]) => 
    api.post(`/characters/user/import`, { userId, characters }),
  getSharedCharacters: (params?: { search?: string; page?: number; pageSize?: number; userId?: string; friendIds?: string; own?: string; sortBy?: string }) => 
    api.get<CharactersResponse>('/characters/shared', params),
  
  toggleLike: (characterId: string) => api.post<{ liked: boolean; likeCount: number }>(`/characters/${characterId}/like`, {}),
  
  getCharacterMeta: (characterId: string) => api.get<{
    id: string
    name: string
    file_type: string
    shared: boolean
    sourceUrl: string | null
    thumbnailUrl: string | null
    exists: boolean
    isOwner: boolean
    likeCount: number
    commentCount: number
    isLiked: boolean
    originalUserId: string | null
  }>(`/characters/${characterId}/meta`),
  
  getCharacterDetail: (characterId: string) => api.get<{
    characterMeta: {
      shared: boolean
      originalUserId: string | null
      likeCount: number
      commentCount: number
      isLiked: boolean
    }
    character: any | null
    exists: boolean
    isOwner: boolean
  }>(`/characters/${characterId}/detail`),
  
  getLikedCharacters: () => api.get<{ likedCharacterIds: string[] }>('/characters/likes/list'),
  
  getComments: (characterId: string, page = 1, limit = 20) => 
    api.get<{ comments: Comment[], total: number, page: number, totalPages: number }>(`/characters/${characterId}/comments`, { page, limit }),
  
  addComment: (characterId: string, content: string) => 
    api.post<Comment>(`/characters/${characterId}/comments`, { content }),
  
  deleteComment: (characterId: string, commentId: string) => 
    api.delete<{ success: boolean }>(`/characters/${characterId}/comments/${commentId}`),
  
  getSource: (id: string) => adminApiClient.get<{
    enabled: boolean
    data: Character | null
    fileType: string
    rawBuffer?: string
    message?: string
  }>(`/characters/${id}/source`),
  
  getMeta: (id: string) => adminApiClient.get<{
    id: string
    name: string
    file_type: string
    shared: boolean
    sourceUrl: string | null
    thumbnailUrl: string | null
  }>(`/characters/${id}/meta`)
}

export const chatApi = {
  send: (characterId: string, message: string, history: Message[], userName?: string, model?: string, custom_model_config?: CustomModelConfig) =>
    api.post<{ response: string }>('/chat', {
      character_id: characterId,
      message,
      history,
      user_name: userName,
      model,
      custom_model_config
    }),

  generateGreeting: (characterId: string) =>
    api.post<{ first_mes: string }>('/chat/generate-greeting', { character_id: characterId })
}

export interface AdminSettings {
  newUserQuota: number
  signinMinQuota: number
  signinMaxQuota: number
  chatQuotaCost: number
  suggestionQuotaCost: number
  maxUserCharacters: number
  maxCharacterSize: number
  maxCommentsPerUserPerCharacter: number
  chatSyncTotalLimit: number
  chatSyncDailyLimit: number
}

export const adminApi = {
  login: (password: string) =>
    api.post<{ token: string }>('/admin/login', { password }),
  
  verify: () => adminApiClient.get<{ valid: boolean }>('/admin/verify'),
  
  getSettings: () => adminApiClient.get<AdminSettings>('/admin/settings'),
  
  updateSettings: (data: Partial<AdminSettings>) =>
    adminApiClient.put<AdminSettings>('/admin/settings', data),
  
  getUsers: () => adminApiClient.get<{ users: User[] }>('/admin/users'),
  
  deleteUser: (userId: string) => adminApiClient.delete<{ users: User[] }>(`/admin/users/${userId}`),
  
  updateUserQuota: (userId: string, quota: number) =>
    adminApiClient.put<{ user: User }>(`/admin/users/${userId}/quota`, { quota }),
  
  getGitSync: () => adminApiClient.get<{
    enabled: boolean
    syncInterval: number
    repoUrl: string
  }>('/admin/git-sync'),
  
  updateGitSync: (data: { syncInterval?: number }) =>
    adminApiClient.put<{ enabled: boolean; syncInterval: number }>('/admin/git-sync', data),
  
  gitPush: () => adminApiClient.post<{ success: boolean }>('/admin/git-sync/push'),
  
  gitPull: () => adminApiClient.post<{ success: boolean }>('/admin/git-sync/pull'),
  
  optimizeCharacterStream: async function* (
    params: {
      characterData: any
      optimizationType: { name: string; system_prompt: string }
      modelId: string
    },
    signal?: AbortSignal
  ): AsyncGenerator<{ content: string; accumulated?: string; error?: string; partialResult?: boolean }> {
    assertBackendEnabled()
    const token = localStorage.getItem('admin_token')
    const url = `${API_BASE}/admin/characters/optimize`
    
    // 开发模式下打印请求日志
    if (import.meta.env.DEV) {
      console.log(`[API Request] POST ${url}`, params)
    }
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify(params),
      signal
    })
    
    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}`
      try {
        const errorData = await response.json()
        if (errorData.error) {
          errorMessage = errorData.error
        }
        
        // 开发模式下打印错误响应
        if (import.meta.env.DEV) {
          console.error(`[API Error] POST ${url}`, { status: response.status, error: errorData })
        }
      } catch (e) {
        // ignore
      }
      throw new Error(errorMessage)
    }
    
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let firstChunk = true

    if (!reader) return

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            if (data === '[DONE]') return
            try {
              const parsed = JSON.parse(data)
              
              // 开发模式下打印第一个响应数据
              if (import.meta.env.DEV && firstChunk) {
                console.log(`[API Response] POST ${url}`, parsed)
                firstChunk = false
              }
              
              yield parsed
              if (parsed.error) throw new Error(parsed.error)
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }
    } finally {
      reader.releaseLock()
    }
  }
}

export const modelsApi = {
  list: () => adminApiClient.get<{ models: Model[], global_default_model: string }>('/models'),
  update: (models: Model[], globalDefaultModel?: string) => 
    adminApiClient.put<{ models: Model[], global_default_model: string }>('/models', { models, global_default_model: globalDefaultModel }),
  test: (params: { modelId?: string; apiKey?: string; apiUrl?: string; provider?: string }) => 
    adminApiClient.post('/models/test', { 
      model_id: params.modelId, 
      api_key: params.apiKey, 
      api_url: params.apiUrl, 
      provider: params.provider 
    }),
  testSingle: (params: { model_id: string; model: string }) => 
    adminApiClient.post<{ success: boolean; response?: any; duration: number }>('/models/test', {
      model_id: params.model_id,
      model: params.model
    }),
  testAll: (params: { modelId: string; modelIds: string[]; concurrency?: number }) => 
    adminApiClient.post<{ results: Array<{ modelId: string; success: boolean; error?: string; duration: number }> }>('/models/test-all', { 
      modelId: params.modelId,
      modelIds: params.modelIds,
      concurrency: params.concurrency
    }),
  listModels: (params: { modelId?: string; apiKey?: string; apiUrl?: string; provider?: string }) => 
    adminApiClient.post<{ models: { id: string; name: string }[] }>('/models/list', { 
      model_id: params.modelId, 
      api_key: params.apiKey, 
      api_url: params.apiUrl, 
      provider: params.provider 
    }),
  delete: (modelId: string) => adminApiClient.delete<any>(`/models/${modelId}`),
  listUnique: () => api.get<{ models: { id: string; name: string; is_default: boolean; providers: { id: string; name: string }[] }[] }>('/models/list-unique'),
  listUniqueAdmin: () => adminApiClient.get<{ models: { id: string; name: string; is_default: boolean; providers: { id: string; name: string }[] }[] }>('/models/list-unique')
}

export const presetsApi = {
  list: () => adminApiClient.get<Preset[]>('/presets'),
  update: (presets: Preset[]) => adminApiClient.put<Preset[]>('/presets', { presets }),
  import: (data: any) => adminApiClient.post('/presets/import', data)
}

export const worldInfoApi = {
  list: () => adminApiClient.get<any[]>('/worldinfo'),
  update: (worldinfo: any[]) => adminApiClient.put<any[]>('/worldinfo', { worldinfo }),
  import: (data: any) => adminApiClient.post('/worldinfo/import', data)
}

export interface RegexScript {
  name?: string
  regex?: string
  replacement?: string
  enabled: boolean
  flags?: string
  promptOnly?: boolean
  markdownOnly?: boolean
  placement?: number[] | boolean
  minDepth?: number
  maxDepth?: number
  scriptName?: string
  findRegex?: string
  replaceString?: string
  trimStrings?: boolean
}

export const regexApi = {
  list: () => adminApiClient.get<RegexScript[]>('/regex'),
  update: (regex: RegexScript[]) => adminApiClient.put<RegexScript[]>('/regex', { regex }),
  import: (data: any) => adminApiClient.post('/regex/import', data)
}

export const optimizationPresetsApi = {
  list: () => adminApiClient.get<OptimizationPreset[]>('/optimization-presets'),
  update: (presets: OptimizationPreset[]) => adminApiClient.put<OptimizationPreset[]>('/optimization-presets', { presets }),
  import: (data: any) => adminApiClient.post('/optimization-presets/import', data)
}

export interface UploadedSync {
  syncId: string
  characterId: string
  characterName: string
  uploadTime: string
  totalDownloads: number
}

export interface ChatSyncMeta {
  userId: string
  syncCount: {
    total: number
    daily: number
    lastResetDate: string
  }
  syncHistory: any[]
  uploadedSyncs: UploadedSync[]
  totalUploadedDownloads: number
}

export interface User {
  id: string
  login: string
  name: string
  avatarUrl: string
  quota: number
  totalChats: number
  lastSigninDate: string | null
  userName: string
  chatSyncMeta?: ChatSyncMeta
}

export interface FriendsResponse {
  friends: FriendCharacter[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const userApi = {
  verify: () => api.get<{ valid: boolean; user: User }>('/auth/verify'),
  signin: () => api.post<{ success: boolean; bonusQuota: number; user: User }>('/auth/signin', {}),
  logout: () => api.post<{ success: boolean }>('/auth/logout', {}),
  getCharacterLimit: () => api.get<{ currentCount: number; baseLimit: number; bonusSlots: number; totalLikes: number; maxLimit: number }>('/auth/character-limit'),
  updateUserName: (userName: string) => api.put<{ success: boolean; user: User }>('/auth/username', { userName }),
  removeFriend: (characterId: string) => api.delete<{ success: boolean; user: User }>(`/auth/friend/${characterId}`),
  getFriends: (params?: { page?: number; pageSize?: number; search?: string }) => 
    api.get<FriendsResponse>('/auth/friends', params)
}

export interface V1ChatCompletionOptions {
  messages: Array<{ role: string; content: string; name?: string }>
  temperature?: number
  model?: string
  stream?: boolean
  mode?: 'chat' | 'suggestions'
}

export const v1Api = {
  chatCompletions: async function* (
    options: V1ChatCompletionOptions,
    signal?: AbortSignal
  ): AsyncGenerator<string> {
    assertBackendEnabled()
    let token = localStorage.getItem('user_token')
    const url = `${API_BASE}/v1/chat/completions`
    const requestBody = {
      messages: options.messages,
      temperature: options.temperature,
      model: options.model,
      stream: true,
      mode: options.mode || 'chat'
    }
    
    // 开发模式下打印请求日志
    if (import.meta.env.DEV) {
      console.log(`[API Request] POST ${url}`, requestBody)
    }
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify(requestBody),
      signal
    })
    
    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}`
      let errorCode = ''
      try {
        const errorData = await response.json()
        if (errorData.error) {
          errorMessage = errorData.error
        }
        errorCode = errorData.code || ''
        
        // 开发模式下打印错误响应
        if (import.meta.env.DEV) {
          console.error(`[API Error] POST ${url}`, { status: response.status, error: errorData })
        }
      } catch (e) {
        // ignore
      }
      
      if (response.status === 401) {
        if (errorCode === 'TOKEN_MISSING' || errorCode === 'TOKEN_INVALID' || 
            errorCode === 'TOKEN_INVALID_ROLE' || errorCode === 'TOKEN_INVALID_USER' ||
            errorCode === 'USER_NOT_FOUND') {
          localStorage.removeItem('user_token')
          localStorage.removeItem('user_data')
          eventBus.emit('user-logout')
          eventBus.emit('auth-error', { type: 'user-only', message: '登录已过期，请重新登录' })
        }
      } else {
        eventBus.emit('api-error', { status: response.status, message: errorMessage })
      }
      throw new Error(errorMessage)
    }
    
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let firstChunk = true

    if (!reader) return

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            if (data === '[DONE]') return
            try {
              const parsed = JSON.parse(data)
              
              // 开发模式下打印第一个响应数据
              if (import.meta.env.DEV && firstChunk) {
                console.log(`[API Response] POST ${url}`, parsed)
                firstChunk = false
              }
              
              if (parsed.content) yield parsed.content
              if (parsed.error) throw new Error(parsed.error)
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }
    } finally {
      reader.releaseLock()
    }
  },

  chatCompletion: async (options: V1ChatCompletionOptions, signal?: AbortSignal): Promise<string> => {
    assertBackendEnabled()
    let token = localStorage.getItem('user_token')
    const url = `${API_BASE}/v1/chat/completions`
    const requestBody = {
      messages: options.messages,
      temperature: options.temperature,
      model: options.model,
      stream: false,
      mode: options.mode || 'suggestions'
    }
    
    // 开发模式下打印请求日志
    if (import.meta.env.DEV) {
      console.log(`[API Request] POST ${url}`, requestBody)
    }
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify(requestBody),
      signal
    })
    
    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}`
      let errorCode = ''
      try {
        const errorData = await response.json()
        if (errorData.error) {
          errorMessage = errorData.error
        }
        errorCode = errorData.code || ''
        
        // 开发模式下打印错误响应
        if (import.meta.env.DEV) {
          console.error(`[API Error] POST ${url}`, { status: response.status, error: errorData })
        }
      } catch (e) {
        // ignore
      }
      
      if (response.status === 401) {
        if (errorCode === 'TOKEN_MISSING' || errorCode === 'TOKEN_INVALID' || 
            errorCode === 'TOKEN_INVALID_ROLE' || errorCode === 'TOKEN_INVALID_USER' ||
            errorCode === 'USER_NOT_FOUND') {
          localStorage.removeItem('user_token')
          localStorage.removeItem('user_data')
          eventBus.emit('user-logout')
          eventBus.emit('auth-error', { type: 'user-only', message: '登录已过期，请重新登录' })
        }
      } else {
        eventBus.emit('api-error', { status: response.status, message: errorMessage })
      }
      throw new Error(errorMessage)
    }
    
    const data = await response.json()
    
    // 开发模式下打印响应数据
    if (import.meta.env.DEV) {
      console.log(`[API Response] POST ${url}`, data)
    }
    
    return data.choices?.[0]?.message?.content || ''
  }
}

export interface SyncStatus {
  totalLimit: number
  dailyLimit: number
  totalUsed: number
  dailyUsed: number
  remainingTotal: number
  remainingDaily: number
  remainingBonus: number
  activeSync?: {
    syncId: string
    syncCode: string
    characterName: string
    createdAt: string
    expiresAt: string
    downloadCount?: number
  }
  totalUploadedDownloads: number
  uploadedSyncs: UploadedSync[]
}

export interface UploadResult {
  success: boolean
  syncId: string
  syncCode: string
  expiresAt: string
  remainingCount: number
}

export interface DownloadResult {
  success: boolean
  characterName: string
  messages: Message[]
  messageCount: number
}

export const chatSyncApi = {
  upload: (characterId: string, characterName: string, messages: Message[]) =>
    api.post<UploadResult>('/chat-sync/upload', { characterId, characterName, messages }),
  
  download: (syncCode: string) =>
    api.post<DownloadResult>('/chat-sync/download', { syncCode: syncCode.toUpperCase() }),
  
  getStatus: (characterId: string) => api.get<SyncStatus>(`/chat-sync/status?characterId=${characterId}`),
  
  cancel: (characterId: string) => api.delete<{ success: boolean }>(`/chat-sync/cancel?characterId=${characterId}`)
};

export interface UserDataSyncStatus {
  totalLimit: number;
  dailyLimit: number;
  totalUsed: number;
  dailyUsed: number;
  remainingTotal: number;
  remainingDaily: number;
  remainingBonus: number;
  activeSync?: {
    syncId: string;
    syncCode: string;
    createdAt: string;
    expiresAt: string;
    downloadCount?: number;
    itemCount?: {
      presets: number;
      worldInfo: number;
      regexScripts: number;
    };
  };
  totalUploadedDownloads: number;
  uploadedSyncs: any[];
}

export interface UserDataUploadResult {
  success: boolean;
  syncId: string;
  syncCode: string;
  expiresAt: string;
}

export interface UserDataDownloadResult {
  success: boolean;
  userData: {
    presets: any[];
    worldInfo: any[];
    regexScripts: any[];
  };
  itemCount: {
    presets: number;
    worldInfo: number;
    regexScripts: number;
  };
}

export const userDataSyncApi = {
  upload: (presets: any[], worldInfo: any[], regexScripts: any[]) =>
    api.post<UserDataUploadResult>('/user-data-sync/upload', { presets, worldInfo, regexScripts }),
  
  download: (syncCode: string) =>
    api.post<UserDataDownloadResult>('/user-data-sync/download', { syncCode: syncCode.toUpperCase() }),
  
  getStatus: () => api.get<UserDataSyncStatus>('/user-data-sync/status'),
  
  cancel: () => api.delete<{ success: boolean }>('/user-data-sync/cancel')
};

// 流浪角色管理 API
export interface OrphanedCharacter {
  id: string;
  name: string;
  description: string;
  thumbnailUrl: string | null;
  avatarUrl: string | null;
  hasDataFile: boolean;
  hasThumbnail: boolean;
  createdAt: number;
  fileSize: number;
  fileType: string;
  quota?: number;
}

export interface OrphanedCharactersResponse {
  characters: OrphanedCharacter[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const orphanedCharactersApi = {
  list: (params?: { page?: number; pageSize?: number; search?: string; sortBy?: string }) =>
    adminApiClient.get<OrphanedCharactersResponse>('/admin/orphaned-characters', params),
  
  assign: (characterId: string, userId: string) =>
    adminApiClient.post<{ success: boolean; characterId: string; userId: string }>(`/admin/orphaned-characters/${characterId}/assign`, { userId }),
  
  delete: (characterId: string) =>
    adminApiClient.delete<{ success: boolean; deletedFiles: string[]; errors: any[] }>(`/admin/orphaned-characters/${characterId}`),
  
  regenerateThumbnail: (characterId: string) =>
    adminApiClient.post<{ success: boolean; thumbnailPath: string; thumbnailUrl: string }>(`/admin/orphaned-characters/${characterId}/regenerate-thumbnail`),
  
  batchAssign: (ids: string[], userId: string) =>
    adminApiClient.post<{ success: boolean; results: any[]; successCount: number; totalCount: number; userId: string }>('/admin/orphaned-characters/batch-assign', { ids, userId }),
  
  batchUpdate: (ids: string[]) =>
    adminApiClient.post<{ success: boolean; results: any[]; successCount: number; totalCount: number }>('/admin/orphaned-characters/batch-update', { ids }),
  
  batchDelete: (ids: string[]) =>
    adminApiClient.post<{ success: boolean; results: any[]; successCount: number; totalCount: number }>('/admin/orphaned-characters/batch-delete', { ids })
};
