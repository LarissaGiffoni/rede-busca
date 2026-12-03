import type { ReactNode } from 'react'
import { ArrowRight, Calendar, LockKeyhole, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { PublicPublication } from '../../types/publication'
import { formatDateBR } from './publicationFormatters'
import PublicationPhoto from './PublicationPhoto'
import { PublicationStatusBadge } from './PublicationStatusBadge'

interface PublicationCardProps {
  publication: PublicPublication
  from?: 'feed' | 'mine'
  extraSection?: ReactNode
}

function PublicationCard({
  publication,
  from = 'feed',
  extraSection,
}: PublicationCardProps) {
  return (
    <article className="pub-card">
      <PublicationPhoto
        photoUrl={publication.photoUrl}
        personName={publication.personName}
        variant="card"
      />

      <div className="pub-card-body">
        <div className="pub-card-meta-top">
          <PublicationStatusBadge status={publication.status} />
          {publication.visibility === 'OWNER_ONLY' && publication.moderation !== 'PUBLIC' ? (
            <span className="pub-visibility-tag">
              <LockKeyhole size={11} aria-hidden="true" />
              {publication.moderation === 'PENDING' ? 'Aguardando revisão' : 'Restrito ao autor'}
            </span>
          ) : (
            <span className="pub-visibility-tag">
              {publication.visibility === 'PUBLIC_DEMO' ? 'Exemplo fictício' : 'Divulgação aprovada'}
            </span>
          )}
        </div>

        <h2 className="pub-card-title">{publication.personName}</h2>
        <p className="pub-card-age">{publication.age} anos</p>

        <dl className="pub-card-facts">
          <div className="pub-card-fact">
            <dt className="visually-hidden">Localidade</dt>
            <dd>
              <MapPin size={14} aria-hidden="true" />
              <span>
                {publication.city}, {publication.state}
              </span>
            </dd>
          </div>
          <div className="pub-card-fact">
            <dt className="visually-hidden">Data do desaparecimento</dt>
            <dd>
              <Calendar size={14} aria-hidden="true" />
              <span>Último contato em {formatDateBR(publication.lastContactDate)}</span>
            </dd>
          </div>
        </dl>

        {extraSection}

        <div className="pub-card-actions">
          <Link
            className="pub-card-link"
            to={`/publicacoes/${publication.id}`}
            state={{ from }}
          >
            Ver detalhes
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}

export default PublicationCard
