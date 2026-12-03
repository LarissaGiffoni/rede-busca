import { useEffect, useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { getPublicationPhoto } from '../../services/publications.service'
import { UserRound } from 'lucide-react'
import { getInitials } from './publicationFormatters'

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
  const { token } = useAuth()
  const [photo, setPhoto] = useState<{ path: string; token: string | null; url: string } | null>(null)

  useEffect(() => {
    if (!photoUrl) return
    const controller = new AbortController()
    let url: string | undefined

    getPublicationPhoto(photoUrl, token ?? undefined, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(blob)
        setPhoto({ path: photoUrl, token, url })
      })
      .catch(() => {
        if (!controller.signal.aborted) setPhoto(null)
      })

    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [photoUrl, token])

  if (photo && photo.path === photoUrl && photo.token === token) {
    return (
      <div className={`pub-photo-frame pub-photo-${variant}`}>
        <img
          src={photo.url}
          alt={`Fotografia autorizada de ${personName}`}
          loading="lazy"
        />
      </div>
    )
  }

  return (
    <div
      className={`pub-photo-frame pub-photo-placeholder pub-photo-${variant}`}
      aria-label={`Fotografia indisponível para ${personName}`}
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
