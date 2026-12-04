import { ApiError, apiRequest } from './api'

const AUTH_TIMEOUT_MS = 20_000

export type PublicUser = {
  id: string
  name: string
  email: string
  createdAt: string
}

export type LoginCredentials = {
  email: string
  password: string
}

export type RegistrationDetails = {
  name: string
  email: string
  password: string
}

type UserResponse = {
  user: PublicUser
}

export type LoginResponse = UserResponse & {
  token: string
}

export function registerUser(details: RegistrationDetails) {
  return apiRequest<UserResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(details),
  })
}

export function loginUser(credentials: LoginCredentials) {
  return apiRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
    timeoutMs: AUTH_TIMEOUT_MS,
  })
}

export async function getCurrentUser(token: string, signal?: AbortSignal) {
  const response = await apiRequest<UserResponse>('/api/auth/me', {
    token,
    signal,
    timeoutMs: AUTH_TIMEOUT_MS,
    cache: 'no-store',
  })

  const user = response?.user
  if (!user || typeof user.id !== 'string' || typeof user.name !== 'string' ||
    typeof user.email !== 'string' || typeof user.createdAt !== 'string') {
    throw new ApiError('O servidor retornou uma sessão inválida.', 0)
  }

  return response
}
