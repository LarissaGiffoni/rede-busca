import { PUBLICATION_STATUS_LABELS, type PublicationStatus } from '../../types/publication'

interface StatusFilterProps {
  id: string
  value: PublicationStatus | ''
  onChange: (value: PublicationStatus | '') => void
}

export default function PublicationStatusFilter({ id, value, onChange }: StatusFilterProps) {
  return (
    <div className="feed-filter-field">
      <label className="question-label" htmlFor={id}>Status</label>
      <select
        id={id}
        className="question-control"
        value={value}
        onChange={(event) => onChange(event.target.value as PublicationStatus | '')}
      >
        <option value="">Todos os status</option>
        {Object.entries(PUBLICATION_STATUS_LABELS).map(([status, label]) => (
          <option key={status} value={status}>{label}</option>
        ))}
      </select>
    </div>
  )
}
