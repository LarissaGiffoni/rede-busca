import { Link } from 'react-router-dom'
import BrandMark from '../layout/BrandMark'

function QuestionnaireHeader() {
  return (
    <header className="dashboard-header questionnaire-header">
      <Link className="dashboard-brand" to="/dashboard" aria-label="Voltar ao início Rede Busca">
        <BrandMark />
        <span className="dashboard-brand-name">Rede Busca</span>
      </Link>
      <span className="questionnaire-header-note">Registro de desaparecimento</span>
    </header>
  )
}

export default QuestionnaireHeader
