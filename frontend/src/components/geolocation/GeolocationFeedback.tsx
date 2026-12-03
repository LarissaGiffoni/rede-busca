import { AlertCircle, RotateCcw } from 'lucide-react'

interface GeolocationFeedbackProps {
  kind: 'loading' | 'info' | 'error'
  message: string
  onRetry?: () => void
  retryLabel?: string
  busy?: boolean
}

function GeolocationFeedback({
  kind,
  message,
  onRetry,
  retryLabel = 'Tentar novamente',
  busy = false,
}: GeolocationFeedbackProps) {
  if (kind === 'error') {
    return (
      <div className="geolocation-error" role="alert">
        <AlertCircle size={17} aria-hidden="true" />
        <p>{message}</p>
        {onRetry && (
          <button
            className="question-back"
            type="button"
            disabled={busy}
            onClick={onRetry}
          >
            <RotateCcw size={14} aria-hidden="true" />
            {retryLabel}
          </button>
        )}
      </div>
    )
  }

  return (
    <div
      className="geolocation-state"
      role="status"
      aria-busy={kind === 'loading' ? true : undefined}
    >
      <span>{message}</span>
      {onRetry && (
        <button className="question-back" type="button" disabled={busy} onClick={onRetry}>
          <RotateCcw size={14} aria-hidden="true" />
          {retryLabel}
        </button>
      )}
    </div>
  )
}

export default GeolocationFeedback
