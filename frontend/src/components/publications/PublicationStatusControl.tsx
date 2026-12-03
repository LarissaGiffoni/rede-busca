import { useId, useState, type FormEvent } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { ApiError } from '../../services/api'
import { changePublicationStatus } from '../../services/publications.service'
import { PUBLICATION_STATUS_LABELS, type PublicationStatus } from '../../types/publication'

const transitions: Record<PublicationStatus, readonly PublicationStatus[]> = {
  OPEN: ['LOCATED', 'CLOSED'],
  LOCATED: ['CLOSED'],
  CLOSED: [],
}

interface StatusControlProps {
  publicationId: string
  currentStatus: PublicationStatus
  onUpdated: (status: PublicationStatus) => void
}

export default function PublicationStatusControl({ publicationId, currentStatus, onUpdated }: StatusControlProps) {
  const selectId = useId()
  const { token, signOut } = useAuth()
  const [nextStatus, setNextStatus] = useState<PublicationStatus | ''>('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const options = transitions[currentStatus] ?? []

  async function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || !nextStatus || busy || !options.includes(nextStatus)) return
    setBusy(true)
    setError('')
    try {
      const { publication } = await changePublicationStatus(publicationId, nextStatus, token)
      setNextStatus('')
      onUpdated(publication.status)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        signOut()
        return
      }
      setError(error instanceof ApiError ? error.message : 'Não foi possível atualizar o status.')
    } finally {
      setBusy(false)
    }
  }

  if (!options.length || !token) return null

  return (
    <form className="pub-status-control" onSubmit={(event) => void saveStatus(event)} aria-busy={busy}>
      <label className="question-label" htmlFor={selectId}>Alterar status</label>
      <div className="pub-status-control-row">
        <select
          id={selectId}
          className="question-control"
          aria-describedby={nextStatus === 'CLOSED' ? `${selectId}-hint` : undefined}
          value={nextStatus}
          disabled={busy}
          onChange={(event) => setNextStatus(event.target.value as PublicationStatus | '')}
        >
          <option value="">Selecione o novo status</option>
          {options.map((status) => (
            <option key={status} value={status}>{PUBLICATION_STATUS_LABELS[status]}</option>
          ))}
        </select>
        <button className="question-back" type="submit" disabled={busy || !nextStatus}>
          {busy ? 'Salvando…' : 'Salvar status'}
        </button>
      </div>
      {nextStatus === 'CLOSED' && (
        <p className="question-hint" id={`${selectId}-hint`}>O encerramento é definitivo.</p>
      )}
      {error && <p className="auth-alert" role="alert">{error}</p>}
    </form>
  )
}
