import { UserRound } from 'lucide-react'
import { getInitials, isSafeHttpUrl } from './publicationFormatters'

interface PublicationPhotoProps {
  photoUrl: string | null
  personName: string
  variant?: 'card' | 'detail'
}

function PublicationPhoto({
  photoUrl,
  personName,
  variant = 'card',
}: PublicationPhotoProps) {
  if (isSafeHttpUrl(photoUrl)) {
    return (
      <div className={`pub-photo-frame pub-photo-${variant}`}>
        <img
          src={photoUrl}
          alt={`Fotografia autorizada de ${personName}`}
          loading="lazy"
        />
      </div>
    )
  }

  return (
    <div
      className={`pub-photo-frame pub-photo-placeholder pub-photo-${variant}`}
      aria-label={`Sem fotografia cadastrada para ${personName}`}
    >
      <div className="pub-photo-placeholder-inner">
        <span className="pub-photo-emblem" aria-hidden="true">
          <UserRound size={variant === 'detail' ? 30 : 22} strokeWidth={1.35} />
        </span>
        <span className="pub-photo-initials" aria-hidden="true">
          {getInitials(personName)}
        </span>
        <span className="pub-photo-caption">Fotografia não disponível</span>
      </div>
    </div>
  )
}

export default PublicationPhoto
