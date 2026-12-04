import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ApplicationStatus from './components/layout/ApplicationStatus'
import ProtectedRoute from './components/auth/ProtectedRoute'
import { useAuth } from './contexts/AuthContext'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import MissingPersonFormPage from './pages/MissingPersonFormPage'
import MyPublicationsPage from './pages/MyPublicationsPage'
import PublicationDetailPage from './pages/PublicationDetailPage'
import PublicationReviewPage from './pages/PublicationReviewPage'
import RegisterPage from './pages/RegisterPage'

function DashboardRedirect() {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: '/dashboard', search, hash }} replace />
}

function App() {
  const { status, retrySession, signOut } = useAuth()

  if (status === 'restoring') {
    return <ApplicationStatus title="Verificando sua sessão…" />
  }

  if (status === 'unavailable') {
    return (
      <ApplicationStatus title="Não foi possível verificar sua sessão" error>
        <button type="button" className="question-continue" onClick={retrySession}>
          Tentar novamente
        </button>
        <button type="button" className="question-back" onClick={signOut}>
          Continuar sem entrar
        </button>
      </ApplicationStatus>
    )
  }

  return (
    <Routes>
      <Route path="/" element={<DashboardRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/publicacoes/:id" element={<PublicationDetailPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/inicio" element={<DashboardRedirect />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/revisao-publicacoes" element={<PublicationReviewPage />} />
        <Route path="/minhas-publicacoes" element={<MyPublicationsPage />} />
        <Route
          path="/desaparecimentos/novo"
          element={<MissingPersonFormPage />}
        />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default App
