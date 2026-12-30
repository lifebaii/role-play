import type { CustomModelConfig } from '@/types'

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
  name?: string
}

export interface LLMOptions {
  temperature?: number
  model?: string
  maxTokens?: number
  topP?: number
  topK?: number
  frequencyPenalty?: number
  presencePenalty?: number
  repetitionPenalty?: number
  minP?: number
  topA?: number
  logitBias?: Record<string, number>
  stop?: string[]
}

export interface StreamCallbacks {
  onChunk: (chunk: string) => void
  onComplete: (fullContent: string) => void
  onError: (error: Error) => void
}

export interface ModelInfo {
  id: string
  name?: string
  owned_by?: string
}

export class APIError extends Error {
  readonly status: number

  constructor(label: string, status: number, errorText: string) {
    super(`${label} API error: ${status} ${errorText}`)
    this.name = 'APIError'
    this.status = status
  }
}

function buildOpenAIHeaders(config: CustomModelConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (config.api_key) {
    headers['Authorization'] = `Bearer ${config.api_key}`
  }
  return headers
}

function buildOpenAIBody(
  model: string,
  messages: LLMMessage[],
  options: LLMOptions,
  stream: boolean
): Record<string, any> {
  const body: Record<string, any> = {
    model,
    messages,
    temperature: options.temperature ?? 1,
    max_tokens: options.maxTokens,
    stream,
  }
  if (options.topP !== undefined) body.top_p = options.topP
  if (options.frequencyPenalty !== undefined) body.frequency_penalty = options.frequencyPenalty
  if (options.presencePenalty !== undefined) body.presence_penalty = options.presencePenalty
  if (options.logitBias && Object.keys(options.logitBias).length > 0) body.logit_bias = options.logitBias
  if (options.stop && options.stop.length > 0) body.stop = options.stop
  return body
}

async function* parseSSEStream(
  body: ReadableStream<Uint8Array>,
  extractContent: (parsed: any) => string | undefined,
  signal?: AbortSignal
): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let streamDone = false
  let emitDone = false
  let detachAbort: (() => void) | undefined

  const cancelStream = () => {
    if (streamDone) return
    streamDone = true
    emitDone = true
    reader.cancel().catch(() => {
      // 连接已经关闭时取消会失败，忽略即可。
    })
  }

  // 验证请求在拿到足够内容后会提前 break，需要主动取消底层流；普通流式输出由 signal 控制。
  if (signal) {
    const onAbort = () => cancelStream()
    if (signal.aborted) onAbort()
    else {
      signal.addEventListener('abort', onAbort, { once: true })
      detachAbort = () => signal.removeEventListener('abort', onAbort)
    }
  }

  try {
    while (!emitDone) {
      const { done, value } = await reader.read()
      if (done) {
        streamDone = true
        break
      }

      buffer += decoder.decode(value, { stream: true })
      // 某些网关用裸 \r 或全部内容挤在最后一行且无结尾换行，统一归一化并冲刷尾行。
      buffer = buffer.replace(/\r/g, '\n')
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const rawLine of lines) {
        const line = rawLine.trimStart()
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trimStart()
        if (!data) continue
        if (data === '[DONE]') {
          emitDone = true
          streamDone = true
          break
        }
        try {
          const parsed = JSON.parse(data)
          if (parsed?.error) throw new Error(formatApiError(parsed.error))
          const content = extractContent(parsed)
          if (content) {
            yield content
            // 调用方可能立刻 break，此时仍需继续把本块里剩余的 SSE 事件读完，
            // 才能返回完整的 content 并让连接正常收尾。
            if (emitDone) break
          }
        } catch (error) {
          // 服务端错误事件需要抛出；JSON 尚未完整等解析错误则跳过该行。
          if (error instanceof Error && !(error instanceof SyntaxError)) throw error
        }
      }
    }

    if (!emitDone && buffer.trim()) {
      const line = buffer.trimStart()
      if (line.startsWith('data:')) {
        const data = line.slice(5).trimStart()
        if (data && data !== '[DONE]') {
          try {
            const parsed = JSON.parse(data)
            const content = extractContent(parsed)
            if (content) yield content
          } catch {
            // 尾行不是完整 JSON 时忽略。
          }
        }
      }
    }
  } finally {
    detachAbort?.()
    if (!streamDone) cancelStream()
    if (streamDone) {
      try {
        reader.releaseLock()
      } catch {
        // 忽略已释放的锁。
      }
    }
  }
}

function extractOpenAIContent(fromParsed: any): string | undefined {
  return (
    fromParsed?.choices?.[0]?.delta?.content ??
    fromParsed?.choices?.[0]?.message?.content ??
    fromParsed?.choices?.[0]?.text ??
    fromParsed?.output_text ??
    fromParsed?.delta?.content ??
    fromParsed?.message?.content
  )
}

function extractAnthropicContent(fromParsed: any): string | undefined {
  if (Array.isArray(fromParsed?.content)) {
    const text = fromParsed.content.map((item: any) => item?.text || '').join('')
    if (text) return text
  }
  if (typeof fromParsed?.completion === 'string') return fromParsed.completion
  if (typeof fromParsed?.output_text === 'string') return fromParsed.output_text
  if (fromParsed?.type === 'content_block_delta' && fromParsed.delta?.text) return fromParsed.delta.text
  if (fromParsed?.type === 'message_start') {
    return extractAnthropicContent(fromParsed.message)
  }
  return undefined
}

function formatApiError(error: any): string {
  if (typeof error === 'string') return error
  if (typeof error?.message === 'string' && error.message.trim()) return error.message.trim()
  try {
    return JSON.stringify(error)
  } catch {
    return 'Unknown API error'
  }
}

// 仅为根地址补版本号，网关自定义路径保持原样。
export function normalizeOpenAIBaseUrl(value: string): string {
  const raw = value.trim()
  if (!raw || raw.startsWith('/')) return raw
  const hasProtocol = /^https?:\/\//i.test(raw)
  if (!hasProtocol && raw.includes('://')) return raw
  const address = hasProtocol ? raw : `https://${raw}`
  try {
    const url = new URL(address)
    if (url.username || url.password) return raw
    if (!hasProtocol && !url.hostname.includes('.') && url.hostname !== 'localhost' && !url.hostname.startsWith('[')) return raw
    if (url.pathname === '/') url.pathname = '/v1'
    return url.href
  } catch {
    return raw
  }
}

function openAIEndpoint(base: string, path: string): string {
  const normalized = normalizeOpenAIBaseUrl(base)
  const url = normalized.startsWith('/') ? new URL(normalized, location.origin) : new URL(normalized)
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('API 地址格式错误')
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${path}`
  return url.href
}

async function* streamOpenAI(
  apiUrl: string,
  apiKey: string,
  model: string,
  messages: LLMMessage[],
  options: LLMOptions,
  signal?: AbortSignal
): AsyncGenerator<string> {
  const response = await fetch(openAIEndpoint(apiUrl, 'chat/completions'), {
    method: 'POST',
    headers: buildOpenAIHeaders({ provider: 'openai', api_url: apiUrl, api_key: apiKey, default_model: model }),
    body: JSON.stringify(buildOpenAIBody(model, messages, options, true)),
    signal
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new APIError('OpenAI', response.status, errorText)
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  // 部分 OpenAI 兼容网关会忽略 stream:true 直接返回完整 JSON，兼容读取避免空回复。
  if (contentType.includes('application/json')) {
    const data = await response.json()
    if (data?.error) throw new Error(`OpenAI API error: ${formatApiError(data.error)}`)
    const content = extractOpenAIContent(data)
    if (content) yield content
    return
  }
  if (!response.body) throw new Error('No response body')
  if (contentType.includes('text/html')) {
    const sample = await response.text()
    throw new Error(`接口返回了非预期内容（HTML）: ${sample.slice(0, 200)}`)
  }

  yield* parseSSEStream(response.body, (parsed) => parsed.choices?.[0]?.delta?.content, signal)
}

async function* streamAnthropic(
  apiUrl: string,
  apiKey: string,
  model: string,
  messages: LLMMessage[],
  options: LLMOptions,
  signal?: AbortSignal
): AsyncGenerator<string> {
  const baseUrl = apiUrl.endsWith('/') ? apiUrl.slice(0, -1) : apiUrl

  const systemMessage = messages.find(m => m.role === 'system')
  const otherMessages = messages.filter(m => m.role !== 'system')

  const anthropicMessages = otherMessages.map(m => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content
  }))

  const body: Record<string, any> = {
    model,
    messages: anthropicMessages,
    max_tokens: options.maxTokens || 4096,
    temperature: options.temperature ?? 1,
    stream: true,
  }
  if (systemMessage) body.system = systemMessage.content
  if (options.topP !== undefined) body.top_p = options.topP
  if (options.topK !== undefined) body.top_k = options.topK
  if (options.stop && options.stop.length > 0) body.stop_sequences = options.stop

  const response = await fetch(`${baseUrl}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify(body),
    signal
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new APIError('Anthropic', response.status, errorText)
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  if (contentType.includes('application/json')) {
    const data = await response.json()
    if (data?.error) throw new Error(`Anthropic API error: ${formatApiError(data.error)}`)
    const content = extractAnthropicContent(data)
    if (content) yield content
    return
  }
  if (!response.body) throw new Error('No response body')

  yield* parseSSEStream(response.body, (parsed) => {
    if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
      return parsed.delta.text
    }
    return undefined
  }, signal)
}

async function* streamKobold(
  apiUrl: string,
  apiKey: string,
  _model: string,
  messages: LLMMessage[],
  options: LLMOptions,
  signal?: AbortSignal
): AsyncGenerator<string> {
  const baseUrl = apiUrl.endsWith('/') ? apiUrl.slice(0, -1) : apiUrl

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`

  const response = await fetch(`${baseUrl}/api/v1/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt: messages.map(m => `${m.role === 'user' ? 'User' : m.role === 'assistant' ? 'Assistant' : 'System'}: ${m.content}`).join('\n'),
      max_length: options.maxTokens,
      temperature: options.temperature ?? 1,
      top_p: options.topP,
      top_k: options.topK,
      rep_pen: options.repetitionPenalty,
    }),
    signal
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new APIError('Kobold', response.status, errorText)
  }

  const data = await response.json()
  if (data.results?.[0]?.text) {
    yield data.results[0].text
  }
}

export async function* streamChat(
  config: CustomModelConfig,
  messages: LLMMessage[],
  options: LLMOptions = {},
  signal?: AbortSignal
): AsyncGenerator<string> {
  const { provider, api_url, api_key, default_model } = config
  const model = options.model || default_model

  if (!api_url || !api_key || !model) {
    throw new Error('Missing API configuration')
  }

  switch (provider) {
    case 'anthropic':
      yield* streamAnthropic(api_url, api_key, model, messages, options, signal)
      break
    case 'kobold':
      yield* streamKobold(api_url, api_key, model, messages, options, signal)
      break
    case 'openai':
    default:
      yield* streamOpenAI(api_url, api_key, model, messages, options, signal)
      break
  }
}

export async function chat(
  config: CustomModelConfig,
  messages: LLMMessage[],
  options: LLMOptions = {},
  signal?: AbortSignal
): Promise<string> {
  let fullContent = ''

  for await (const chunk of streamChat(config, messages, options, signal)) {
    fullContent += chunk
  }

  return fullContent
}

export async function fetchModelList(config: CustomModelConfig): Promise<ModelInfo[]> {
  const { provider, api_url, api_key } = config
  const baseUrl = api_url.endsWith('/') ? api_url.slice(0, -1) : api_url

  try {
    if (provider === 'anthropic') {
      return []
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (api_key) {
      headers['Authorization'] = `Bearer ${api_key}`
    }

    const endpoint = provider === 'kobold' ? `${baseUrl}/models` : openAIEndpoint(api_url, 'models')
    const response = await fetch(endpoint, { headers })

    if (!response.ok) {
      throw new Error(`Failed to fetch models: ${response.status}`)
    }

    const data = await response.json()
    const models = data.data || data.models || []
    return models.map((m: any) => ({
      id: m.id || m.name || m,
      name: m.name || m.id || m,
      owned_by: m.owned_by || m.owner || undefined,
    }))
  } catch (e: any) {
    console.warn('Failed to fetch model list:', e.message)
    return []
  }
}

export type ModelTestStatus = 'ok' | 'error' | 'timeout' | 'cancelled'
export type ModelTestErrorCode =
  | 'missing_config'
  | 'invalid_url'
  | 'unauthorized'
  | 'not_found'
  | 'rate_limited'
  | 'empty_response'
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'api_error'
  | 'unknown'

export interface ModelTestResult {
  status: ModelTestStatus
  code: ModelTestErrorCode | 'ok'
  message: string
  elapsedMs: number
  httpStatus?: number
}

const MODEL_TEST_TIMEOUT_MS = 15000

/**
 * 验证当前模型是否可用：使用传入配置发一次最小的真实推理请求，
 * 支持 OpenAI 兼容 / Anthropic（以及旧 Kobold 协议），对 15 秒超时、
 * 取消、网络错误、鉴权错误和非流式 JSON 返回给出明确状态。
 */
export async function verifyModel(
  config: CustomModelConfig,
  signal?: AbortSignal
): Promise<ModelTestResult> {
  const startedAt = performance.now()
  const finished = (
    status: ModelTestStatus,
    code: ModelTestResult['code'],
    message: string,
    httpStatus?: number
  ): ModelTestResult => ({
    status,
    code,
    message,
    elapsedMs: Math.max(0, Math.round(performance.now() - startedAt)),
    httpStatus,
  })

  const { provider, api_url, api_key, default_model } = config
  if (!api_url.trim() || !api_key.trim() || !default_model.trim()) {
    return finished('error', 'missing_config', 'missing config')
  }
  if (provider === 'openai') {
    try {
      const normalized = normalizeOpenAIBaseUrl(api_url)
      const url = normalized.startsWith('/') ? new URL(normalized, location.origin) : new URL(normalized)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('invalid protocol')
    } catch {
      return finished('error', 'invalid_url', 'Invalid URL')
    }
  }

  const controller = new AbortController()
  let timedOut = false
  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, MODEL_TEST_TIMEOUT_MS)
  const onExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  try {
    const testMessages: LLMMessage[] = [{ role: 'user', content: 'Hi' }]
    const options: LLMOptions = { maxTokens: 10 }
    let hasOutput = false
    const stream = streamChat(config, testMessages, options, controller.signal)
    for await (const chunk of stream) {
      if (chunk && chunk.trim()) {
        hasOutput = true
        break
      }
    }
    if (!hasOutput) {
      return finished('error', 'empty_response', 'Empty response')
    }
    return finished('ok', 'ok', 'ok')
  } catch (error: any) {
    if (timedOut || error?.name === 'TimeoutError') {
      return finished('timeout', 'timeout', 'timeout')
    }
    if (error?.name === 'AbortError' || (signal?.aborted && !timedOut)) {
      return finished('cancelled', 'cancelled', 'cancelled')
    }
    const rawMessage = typeof error?.message === 'string' && error.message ? error.message : 'Connection failed'
    const statusError = error instanceof APIError ? error.status : undefined
    if (statusError === 401 || statusError === 403) return finished('error', 'unauthorized', rawMessage, statusError)
    if (statusError === 404) return finished('error', 'not_found', rawMessage, 404)
    if (statusError === 429) return finished('error', 'rate_limited', rawMessage, 429)
    if (error instanceof TypeError && /fetch|network|load|Failed to /i.test(rawMessage)) {
      return finished('error', 'network', rawMessage)
    }
    return finished('error', statusError ? 'api_error' : 'unknown', rawMessage, statusError)
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

/** 兼容旧调用方的简单包装：不暴露超时/取消细分，仅返回成功或失败消息。 */
export async function testConnection(
  config: CustomModelConfig,
  signal?: AbortSignal
): Promise<{ success: boolean; message: string; status?: ModelTestStatus; code?: ModelTestResult['code']; elapsedMs?: number }> {
  const result = await verifyModel(config, signal)
  return {
    success: result.status === 'ok',
    message: result.message,
    status: result.status,
    code: result.code,
    elapsedMs: result.elapsedMs,
  }
}
