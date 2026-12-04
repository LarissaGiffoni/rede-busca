import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  getCurrentUser,
  loginUser,
  type LoginCredentials,
  type PublicUser,
} from '../services/auth.service'
import { ApiError } from '../services/api'

type Session =
  | { status: 'anonymous' }
  | { status: 'restoring' | 'unavailable'; token: string }
  | { status: 'authenticated'; token: string; user: PublicUser }

type AuthContextValue = {
  token: string | null
  user: PublicUser | null
  status: Session['status']
  retrySession: () => void
  signIn: (credentials: LoginCredentials) => Promise<void>
  signOut: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)
const SESSION_KEY = 'rede-busca.session'

function readSession(): Session {
  try {
    const token = sessionStorage.getItem(SESSION_KEY)
    if (token) return { status: 'restoring', token }
  } catch {
    // O navegador pode bloquear o armazenamento.
  }
  return { status: 'anonymous' }
}

function saveToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(SESSION_KEY, token)
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // A sessão permanece disponível em memória enquanto a página estiver aberta.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession)
  const pendingToken = session.status === 'restoring' ? session.token : null

  useEffect(() => {
    if (!pendingToken) return

    const controller = new AbortController()
    getCurrentUser(pendingToken, controller.signal)
      .then(({ user }) => {
        if (!controller.signal.aborted) {
          setSession({ status: 'authenticated', token: pendingToken, user })
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          saveToken(null)
          setSession({ status: 'anonymous' })
          return
        }
        setSession({ status: 'unavailable', token: pendingToken })
      })

    return () => controller.abort()
  }, [pendingToken])

  const retrySession = useCallback(() => {
    setSession((current) => current.status === 'unavailable'
      ? { status: 'restoring', token: current.token }
      : current)
  }, [])

  const signIn = useCallback(async (credentials: LoginCredentials) => {
    const loginResponse = await loginUser(credentials)

    const currentUser = await getCurrentUser(loginResponse.token)
    saveToken(loginResponse.token)
    setSession({ status: 'authenticated', token: loginResponse.token, user: currentUser.user })
  }, [])

  const signOut = useCallback(() => {
    saveToken(null)
    setSession({ status: 'anonymous' })
  }, [])

  const value = useMemo(
    () => ({
      status: session.status,
      token: session.status === 'authenticated' ? session.token : null,
      user: session.status === 'authenticated' ? session.user : null,
      retrySession,
      signIn,
      signOut,
    }),
    [session, retrySession, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.')
  }

  return context
}
