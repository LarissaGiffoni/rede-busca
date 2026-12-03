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
