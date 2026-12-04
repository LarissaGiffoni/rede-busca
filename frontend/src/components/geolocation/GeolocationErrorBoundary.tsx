import { Component, type ReactNode } from 'react'
import GeolocationFeedback from './GeolocationFeedback'

export default class GeolocationErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <GeolocationFeedback
        kind="error"
        message="Não foi possível exibir o mapa. Você pode continuar usando a página."
        onRetry={() => this.setState({ failed: false })}
        retryLabel="Tentar carregar o mapa novamente"
      />
    )
  }
}
