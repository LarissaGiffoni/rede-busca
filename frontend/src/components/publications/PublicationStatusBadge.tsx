import { Clock, LockKeyhole } from 'lucide-react'
import {
  PUBLICATION_STATUS_LABELS,
  type PublicationStatus,
} from '../../types/publication'

export function PublicationStatusBadge({ status }: { status: PublicationStatus }) {
  const label = PUBLICATION_STATUS_LABELS[status] ?? 'Em aberto'
  return (
    <span className={`pub-status-badge status-${status.toLowerCase()}`}>
      <span className="pub-status-dot" aria-hidden="true" />
      {label}
    </span>
  )
}

/**
 * Estrutura preparada para futura alteração de status na área "Minhas publicações".
 * Nesta etapa, apenas exibe o status atual e sinaliza a futura funcionalidade sem alterar o banco.
 */
export function FuturePublicationStatusControl({
  publicationId,
  currentStatus,
}: {
  publicationId: string
  currentStatus: PublicationStatus
}) {
  const selectId = `future-status-${publicationId}`

  return (
    <div className="pub-future-status" aria-label="Estrutura futura para alteração de status">
      <div className="pub-future-status-head">
        <label htmlFor={selectId}>Status do caso</label>
        <span className="pub-future-status-tag">
          <Clock size={12} aria-hidden="true" />
          Alteração em etapa futura
        </span>
      </div>
      <div className="pub-future-status-row">
        <select
          id={selectId}
          className="question-control pub-future-status-select"
          value={currentStatus}
          disabled
          aria-describedby={`${selectId}-hint`}
        >
          <option value="OPEN">{PUBLICATION_STATUS_LABELS.OPEN}</option>
          <option value="LOCATED">{PUBLICATION_STATUS_LABELS.LOCATED}</option>
          <option value="CLOSED">{PUBLICATION_STATUS_LABELS.CLOSED}</option>
        </select>
      </div>
      <p id={`${selectId}-hint`} className="pub-future-status-hint">
        <LockKeyhole size={12} aria-hidden="true" />
        A atualização de status será habilitada em uma próxima atualização.
      </p>
    </div>
  )
}
