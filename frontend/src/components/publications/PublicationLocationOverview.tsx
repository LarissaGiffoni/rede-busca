import { TRANSPORT_LABELS, type PublicPublication } from '../../types/publication'
import { formatLongDateBR } from './publicationFormatters'
import GeolocationExplorer from '../geolocation/GeolocationExplorer'

interface PublicationLocationOverviewProps {
  publication: PublicPublication
}

/**
 * Exibe referências municipais autorizadas sem divulgar endereço residencial
 * exato nem raio individualizado para registros reais.
 */
function PublicationLocationOverview({ publication }: PublicationLocationOverviewProps) {
  return (
    <section
      className="detail-section detail-location-section"
      aria-labelledby="location-overview-heading"
    >
      <div className="detail-section-header">
        <p className="question-step-kicker">Localidade aproximada</p>
        <h2 id="location-overview-heading">Região do último contato</h2>
      </div>

      <dl className="detail-facts-grid">
        <div className="detail-fact">
          <dt>Data e horário aproximado</dt>
          <dd>
            {formatLongDateBR(publication.lastContactDate)} às {publication.lastContactTime}
          </dd>
        </div>
        <div className="detail-fact">
          <dt>Bairro / região aproximada</dt>
          <dd>{publication.neighborhood}</dd>
        </div>
        <div className="detail-fact">
          <dt>Cidade e estado</dt>
          <dd>
            {publication.city} — {publication.state}
          </dd>
        </div>
        <div className="detail-fact">
          <dt>Deslocamento provável informado</dt>
          <dd>
            {publication.likelyTransport
              ? TRANSPORT_LABELS[publication.likelyTransport]
              : 'Não informado'}
          </dd>
        </div>
      </dl>

      <GeolocationExplorer
        key={`${publication.city}:${publication.state}`}
        city={publication.city}
        state={publication.state}
        simulationInput={
          publication.visibility === 'PUBLIC_DEMO'
            ? {
                lastContactDate: publication.lastContactDate,
                lastContactTime: publication.lastContactTime,
                likelyTransport: publication.likelyTransport ?? 'unknown',
              }
            : undefined
        }
        simulationDescription={
          publication.visibility === 'PUBLIC_DEMO'
            ? 'Somente neste registro demonstrativo fictício: o círculo é uma simulação acadêmica ilustrativa, sem validade científica ou operacional, e não representa localização provável nem delimita busca real.'
            : undefined
        }
      />
    </section>
  )
}

export default PublicationLocationOverview
