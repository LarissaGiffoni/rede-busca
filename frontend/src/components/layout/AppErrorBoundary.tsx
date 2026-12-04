import { Component, type ReactNode } from 'react'
import ApplicationStatus from './ApplicationStatus'

export default class AppErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <ApplicationStatus title="Não foi possível exibir esta página" error>
        <button type="button" className="question-continue" onClick={() => window.location.reload()}>
          Recarregar página
        </button>
        <a className="question-back" href="/dashboard">Voltar para o início</a>
      </ApplicationStatus>
    )
  }
}
