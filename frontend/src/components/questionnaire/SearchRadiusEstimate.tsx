import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Compass, Info, RefreshCw } from 'lucide-react'
import { ApiError } from '../../services/api'
import { requestSearchRadiusEstimate } from '../../services/searchRadius.service'
import type { TransportMode } from '../../types/questionnaire'
import type {
  ElapsedTimeBreakdown,
  SearchRadiusEstimate as SearchRadiusEstimateData,
} from '../../types/searchRadius'

type SearchRadiusEstimateProps = {
  lastContactDate: string
  lastContactTime: string
  likelyTransport: TransportMode | ''
  token: string | null
  onEditCircumstances?: () => void
}

function formatRadiusKm(radiusKm: number): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(radiusKm)
}

function formatElapsedTime(elapsed: ElapsedTimeBreakdown): string {
  if (elapsed.totalMilliseconds === 0) return '0 min'
  if (elapsed.hours === 0 && elapsed.minutes === 0) return `${elapsed.seconds} s`
  if (elapsed.hours === 0) return `${elapsed.minutes} min`
  if (elapsed.minutes === 0) return `${elapsed.hours} h`
  return `${elapsed.hours} h ${elapsed.minutes} min`
}

function formatReferenceTime(isoString: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(isoString))
}

type CalculationResultState = {
  key: string
  estimate: SearchRadiusEstimateData | null
  errorMessage: string
}

function mapCalculationError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return 'Sua sessão expirou. Renove a autenticação abaixo para recalcular a simulação.'
  }
  if (error instanceof ApiError) {
    return error.details[0]?.message || error.message
  }
  return 'Não foi possível calcular a estimativa demonstrativa no momento.'
}

function SearchRadiusEstimate({
  lastContactDate,
  lastContactTime,
  likelyTransport,
  token,
  onEditCircumstances,
}: SearchRadiusEstimateProps) {
  const [resultState, setResultState] = useState<CalculationResultState | null>(null)
  const [recalculating, setRecalculating] = useState(false)
  const activeControllerRef = useRef<AbortController | null>(null)
  const requestSeqRef = useRef(0)

  const hasDateAndTime = Boolean(lastContactDate && lastContactTime)
  const canCalculate = Boolean(token && hasDateAndTime && likelyTransport)
  const requestKey = canCalculate
    ? `${lastContactDate}|${lastContactTime}|${likelyTransport}|${token}`
    : ''

  useEffect(() => {
    if (!canCalculate || !token || !likelyTransport) {
      return
    }

    activeControllerRef.current?.abort()
    const controller = new AbortController()
    activeControllerRef.current = controller
    const requestSeq = ++requestSeqRef.current

    requestSearchRadiusEstimate(
      {
        lastContactDate,
        lastContactTime,
        likelyTransport,
      },
      token,
      controller.signal,
    ).then(
      (estimate) => {
        if (controller.signal.aborted || requestSeq !== requestSeqRef.current) return
        setResultState({ key: requestKey, estimate, errorMessage: '' })
      },
      (error: unknown) => {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === 'AbortError') ||
          requestSeq !== requestSeqRef.current
        ) {
          return
        }
        setResultState({
          key: requestKey,
          estimate: null,
          errorMessage: mapCalculationError(error),
        })
      },
    )

    return () => {
      controller.abort()
    }
  }, [canCalculate, lastContactDate, lastContactTime, likelyTransport, requestKey, token])

  const handleRecalculate = async () => {
    if (!canCalculate || !token || !likelyTransport || recalculating) return

    activeControllerRef.current?.abort()
    const controller = new AbortController()
    activeControllerRef.current = controller
    const requestSeq = ++requestSeqRef.current

    setRecalculating(true)

    try {
      const estimate = await requestSearchRadiusEstimate(
        {
          lastContactDate,
          lastContactTime,
          likelyTransport,
        },
        token,
        controller.signal,
      )
      if (controller.signal.aborted || requestSeq !== requestSeqRef.current) return
      setResultState({ key: requestKey, estimate, errorMessage: '' })
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === 'AbortError') ||
        requestSeq !== requestSeqRef.current
      ) {
        return
      }
      setResultState({
        key: requestKey,
        estimate: null,
        errorMessage: mapCalculationError(error),
      })
    } finally {
      if (!controller.signal.aborted && requestSeq === requestSeqRef.current) {
        setRecalculating(false)
      }
    }
  }

  const currentResult = resultState?.key === requestKey ? resultState : null
  const loading = canCalculate && (recalculating || currentResult === null)
  const estimate = currentResult?.estimate ?? null
  const errorMessage = currentResult?.errorMessage ?? ''

  return (
    <section
      className="review-section radius-estimate-section"
      aria-labelledby="search-radius-heading"
    >
      <div className="review-section-heading">
        <div>
          <p className="question-step-kicker">Simulação acadêmica · parâmetro ilustrativo</p>
          <h3 id="search-radius-heading">Raio hipotético de deslocamento</h3>
          <p>
            Estimativa determinística ilustrativa baseada no tempo decorrido desde o último contato.
          </p>
        </div>
        <div className="radius-estimate-actions">
          {canCalculate && (
            <button
              className="review-edit-button radius-recalculate-button"
              type="button"
              onClick={handleRecalculate}
              disabled={loading}
              aria-busy={loading}
            >
              <RefreshCw size={12} aria-hidden="true" />
              {loading ? 'Calculando…' : 'Recalcular'}
            </button>
          )}
          {onEditCircumstances && (
            <button
              className="review-edit-button"
              type="button"
              onClick={onEditCircumstances}
            >
              Editar
            </button>
          )}
        </div>
      </div>

      {!hasDateAndTime && (
        <div className="radius-unavailable-note" role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <p>
            Estimativa indisponível: informe a data e o horário do último contato na etapa de
            Circunstâncias. Esta ausência não impede a publicação.
          </p>
        </div>
      )}

      {hasDateAndTime && !likelyTransport && (
        <div className="radius-unavailable-note" role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <p>
            Estimativa indisponível: nenhum meio de deslocamento foi selecionado na etapa de
            Circunstâncias. Esta ausência não impede a publicação.
          </p>
        </div>
      )}

      {hasDateAndTime && likelyTransport && !token && (
        <div className="radius-unavailable-note" role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <p>
            Sessão ausente ou expirada. Entre novamente para consultar a estimativa demonstrativa.
          </p>
        </div>
      )}

      {canCalculate && loading && !estimate && (
        <p className="radius-loading" role="status" aria-live="polite">
          Calculando estimativa demonstrativa…
        </p>
      )}

      {canCalculate && errorMessage && (
        <div className="auth-alert radius-error-alert" role="alert">
          <p>{errorMessage}</p>
          <p className="radius-error-subnote">
            A indisponibilidade desta simulação não impede a publicação do registro.
          </p>
        </div>
      )}

      {canCalculate && estimate && (
        <>
          <dl className="review-list radius-metrics-list">
            <div className="review-line">
              <dt>Tempo decorrido</dt>
              <dd>{formatElapsedTime(estimate.elapsedTime)}</dd>
            </div>
            <div className="review-line">
              <dt>Meio de deslocamento</dt>
              <dd>
                {estimate.transportLabel}
                {estimate.hypotheticalSpeedKmh !== null
                  ? ` · ${estimate.hypotheticalSpeedKmh} km/h (ilustrativo)`
                  : ''}
              </dd>
            </div>
            <div className="review-line">
              <dt>Raio hipotético</dt>
              <dd className={estimate.available ? 'radius-highlight-value' : 'radius-muted-value'}>
                {estimate.available && estimate.radiusKm !== null ? (
                  <>
                    <Compass size={14} aria-hidden="true" />
                    <span>{formatRadiusKm(estimate.radiusKm)} km</span>
                  </>
                ) : (
                  'Indisponível'
                )}
              </dd>
            </div>
            <div className="review-line">
              <dt>Horário de referência</dt>
              <dd>{formatReferenceTime(estimate.referenceTime)}</dd>
            </div>
          </dl>

          {!estimate.available && estimate.unavailableReason && (
            <div className="radius-unavailable-note" role="status">
              <AlertCircle size={16} aria-hidden="true" />
              <div>
                <p>{estimate.unavailableReason}</p>
                <p className="radius-unavailable-subnote">
                  Você pode continuar e publicar o registro normalmente mesmo com a estimativa
                  indisponível.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      <aside className="radius-disclaimer" aria-label="Aviso sobre limitações da simulação">
        <Info size={16} aria-hidden="true" />
        <div>
          <strong>Simulação acadêmica — uso exclusivamente demonstrativo</strong>
          <p>
            Esta estimativa não prevê a localização de uma pessoa, não delimita uma busca real e
            não substitui a atuação das autoridades. As velocidades exibidas (a pé: 4 km/h; veículo:
            40 km/h; transporte público: 25 km/h) são parâmetros ilustrativos e não representam
            velocidades máximas reais ou cientificamente validadas.
          </p>
        </div>
      </aside>
    </section>
  )
}

export default SearchRadiusEstimate
