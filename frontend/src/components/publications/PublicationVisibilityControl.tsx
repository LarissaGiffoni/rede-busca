import { useState } from 'react'
import { updatePublicationVisibility } from '../../services/publications.service'
import type { PublicPublication } from '../../types/publication'

export default function PublicationVisibilityControl({ publication, token, onUpdated }: {
  publication: PublicPublication
  token: string
  onUpdated: () => Promise<void>
}) {
  const [consent, setConsent] = useState(false)
  const [publishPhotos, setPublishPhotos] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const state = publication.moderation ?? 'PRIVATE'

  async function change() {
    if (busy || (state === 'PRIVATE' && !consent)) return
    setBusy(true)
    setError('')
    try {
      await updatePublicationVisibility(publication.id, token,
        state === 'PRIVATE' ? { action: 'request', consent: true, publishPhotos } : { action: 'revoke' })
      await onUpdated()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Não foi possível alterar a visibilidade.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="pub-status-control" aria-label="Visibilidade da publicação" aria-busy={busy}>
      <p className="question-hint">
        {state === 'PRIVATE' ? 'Registro privado' : state === 'PENDING' ? 'Aguardando revisão' : 'Divulgação pública aprovada'}
      </p>
      {publication.age < 18 ? <p className="question-hint">Registros de menores permanecem privados.</p> : (
        <>
          {state === 'PRIVATE' && (
            <>
              <label className="question-check-line">
                <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
                <span>Tenho autorização para divulgar nome, idade, município, data do último contato e status após revisão.</span>
              </label>
              {Boolean(publication.photoUrls?.length) && (
                <label className="question-check-line">
                  <input type="checkbox" checked={publishPhotos} onChange={event => setPublishPhotos(event.target.checked)} />
                  <span>Também tenho autorização para divulgar as fotografias anexadas.</span>
                </label>
              )}
            </>
          )}
          <button type="button" className="question-back"
            disabled={busy || (state === 'PRIVATE' && !consent)} onClick={() => void change()}>
            {busy ? 'Salvando…' : state === 'PRIVATE' ? 'Solicitar divulgação' :
              state === 'PENDING' ? 'Cancelar solicitação' : 'Revogar divulgação'}
          </button>
        </>
      )}
      {error && <p className="auth-alert" role="alert">{error}</p>}
    </section>
  )
}
