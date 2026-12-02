import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/auth/ProtectedRoute'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import MissingPersonFormPage from './pages/MissingPersonFormPage'
import MyPublicationsPage from './pages/MyPublicationsPage'
import PublicationDetailPage from './pages/PublicationDetailPage'
import RegisterPage from './pages/RegisterPage'

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/publicacoes/:id" element={<PublicationDetailPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/inicio" element={<Navigate to="/dashboard" replace />} />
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
