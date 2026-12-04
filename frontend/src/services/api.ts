export type ApiValidationDetail = {
  field: string
  message: string
}

export class ApiError extends Error {
  public readonly status: number
  public readonly details: ApiValidationDetail[]

  constructor(
    message: string,
    status: number,
    details: ApiValidationDetail[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

type RequestOptions = Omit<RequestInit, 'headers'> & {
  headers?: HeadersInit
  token?: string
  timeoutMs?: number
}

function getApiBaseUrl() {
  const configuredUrl = import.meta.env.VITE_API_URL?.trim()

  if (configuredUrl) {
    try {
      const url = new URL(configuredUrl)
      if (!url.username && !url.password && !url.search && !url.hash &&
        (url.protocol === 'https:' || (import.meta.env.DEV && url.protocol === 'http:'))) {
        return configuredUrl.replace(/\/+$/, '')
      }
    } catch {
      // A mensagem de configuração também cobre URLs malformadas.
    }
    throw new ApiError('Configure uma URL HTTPS válida para a API.', 0)
  }

  if (import.meta.env.DEV) {
    return 'http://localhost:3000'
  }

  throw new ApiError('A URL da API não está configurada.', 0)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseDetails(value: unknown): ApiValidationDetail[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): ApiValidationDetail[] => {
    if (
      isRecord(item) &&
      typeof item.field === 'string' &&
      typeof item.message === 'string'
    ) {
      return [{ field: item.field, message: item.message }]
    }

    return []
  })
}

export function apiRequest<T>(path: string, options?: RequestOptions): Promise<T>
export function apiRequest(path: string, options: RequestOptions, responseType: 'blob'): Promise<Blob>
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
  responseType: 'json' | 'blob' = 'json',
): Promise<T | Blob> {
  const { timeoutMs, signal, ...requestOptions } = options
  if (timeoutMs === undefined) return request<T>(path, options, responseType)

  const controller = new AbortController()
  const cancel = () => controller.abort(signal?.reason)
  if (signal?.aborted) cancel()
  else signal?.addEventListener('abort', cancel, { once: true })

  let timedOut = false
  const timeout = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    return await request<T>(path, { ...requestOptions, signal: controller.signal }, responseType)
  } catch (error) {
    if (timedOut) throw new ApiError('O servidor demorou para responder. Tente novamente.', 0)
    throw error
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', cancel)
  }
}

async function request<T>(
  path: string,
  options: Omit<RequestOptions, 'timeoutMs'>,
  responseType: 'json' | 'blob',
): Promise<T | Blob> {
  const { token, ...requestOptions } = options
  const headers = new Headers(requestOptions.headers)

  if (requestOptions.body && !(requestOptions.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...requestOptions,
      headers,
    })
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError(
        'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
        0,
      )
    }

    throw error
  }

  if (response.ok && responseType === 'blob') return response.blob()

  const responseText = await response.text()
  let payload: unknown

  if (responseText) {
    try {
      payload = JSON.parse(responseText)
    } catch {
      if (response.ok) {
        throw new ApiError('O servidor retornou uma resposta inválida.', response.status)
      }
    }
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === 'string'
        ? payload.error
        : 'Não foi possível concluir a solicitação. Tente novamente.'
    const details = isRecord(payload) ? parseDetails(payload.details) : []

    throw new ApiError(message, response.status, details)
  }

  if (payload === undefined) {
    throw new ApiError('O servidor retornou uma resposta vazia.', response.status)
  }

  return payload as T
}
