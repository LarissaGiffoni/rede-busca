import { Compass, MapPin } from 'lucide-react'
import { TRANSPORT_LABELS, type PublicPublication } from '../../types/publication'
import { formatLongDateBR } from './publicationFormatters'

interface PublicationLocationOverviewProps {
  publication: PublicPublication
}

/**
 * Organiza os dados de localidade aproximada em um componente dedicado,
 * estruturado para receber a camada cartográfica OpenStreetMap em etapa futura
 * sem expor endereços exatos, coordenadas precisas ou raio hipotético.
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

      <div
        className="detail-map-slot"
        data-map-provider="openstreetmap-pending"
        aria-label="Espaço reservado para futura visualização cartográfica com OpenStreetMap"
      >
        <div className="detail-map-slot-icon" aria-hidden="true">
          <Compass size={20} strokeWidth={1.35} />
        </div>
        <div>
          <p className="detail-map-slot-title">
            <MapPin size={14} aria-hidden="true" />
            {publication.neighborhood} · {publication.city}, {publication.state}
          </p>
          <p className="detail-map-slot-caption">
            Referência aproximada por bairro e município. A visualização cartográfica com
            OpenStreetMap será integrada nesta área em uma próxima etapa, preservando a
            privacidade do endereço exato.
          </p>
        </div>
      </div>
    </section>
  )
}

export default PublicationLocationOverview
