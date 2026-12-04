import { useState } from 'react'
import { MapPinned } from 'lucide-react'
import GeolocationExplorer from './GeolocationExplorer'
import { createFictitiousDemoEstimateInput } from './geolocationFormatters'

const DEMO_DESCRIPTION =
  'Cenário sintético de 30 minutos, a pé, em uma localidade municipal genérica. Não usa respostas do questionário nem representa uma pessoa ou ocorrência.'

function GeolocationDemoPreview() {
  const [expanded, setExpanded] = useState(false)
  const [simulationInput, setSimulationInput] = useState<ReturnType<
    typeof createFictitiousDemoEstimateInput
  > | null>(null)

  const togglePreview = () => {
    if (expanded) {
      setExpanded(false)
      return
    }
    setSimulationInput(createFictitiousDemoEstimateInput())
    setExpanded(true)
  }

  return (
    <section className="geolocation-demo-preview" aria-labelledby="geolocation-demo-title">
      <div>
        <p className="question-step-kicker">Prévia opcional</p>
        <h3 id="geolocation-demo-title">Conheça a visualização cartográfica</h3>
        <p>
          A demonstração usa apenas uma localidade municipal genérica e parâmetros sintéticos.
          Nenhuma resposta deste questionário é enviada aos provedores de mapas.
        </p>
      </div>
      <button
        className="question-back"
        type="button"
        aria-expanded={expanded}
        aria-controls="geolocation-demo-content"
        onClick={togglePreview}
      >
        <MapPinned size={15} aria-hidden="true" />
        {expanded ? 'Fechar demonstração' : 'Abrir demonstração fictícia'}
      </button>
      {expanded && simulationInput && (
        <div id="geolocation-demo-content" className="geolocation-demo-content">
          <GeolocationExplorer
            city="Brasília"
            state="DF"
            simulationInput={simulationInput}
            simulationDescription={DEMO_DESCRIPTION}
          />
        </div>
      )}
    </section>
  )
}

export default GeolocationDemoPreview
