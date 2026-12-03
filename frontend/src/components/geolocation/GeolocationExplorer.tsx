import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { ApiError } from '../../services/api'
import { geocodeLocality, listNearbyPlaces } from '../../services/geolocation.service'
import { requestSearchRadiusEstimate } from '../../services/searchRadius.service'
import type { SearchRadiusCalculationInput, SearchRadiusEstimate } from '../../types/searchRadius'
import type {
  ConfirmedLocation,
  GeocodeCandidate,
  NearbyPlace,
  NearbyPlaceCategory,
} from '../../types/geolocation'
import GeolocationFeedback from './GeolocationFeedback'
import GeolocationLegend from './GeolocationLegend'
import NearbyPlaceFilters from './NearbyPlaceFilters'
import NearbyPlaceList from './NearbyPlaceList'
import { radiusMetersForEstimate } from './geolocationFormatters'

const GeolocationMap = lazy(() => import('./GeolocationMap'))
const SERVICE_RADIUS_KM = 10
const PLACE_CATEGORIES: NearbyPlaceCategory[] = ['hospital', 'health-unit', 'police']

interface GeolocationExplorerProps {
  city: string
  state: string
  simulationInput?: SearchRadiusCalculationInput
  simulationDescription?: string
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}

function GeolocationExplorer({
  city,
  state,
  simulationInput,
  simulationDescription,
}: GeolocationExplorerProps) {
  const { token, signOut } = useAuth()
  const [candidates, setCandidates] = useState<GeocodeCandidate[]>([])
  const [selectedCandidateId, setSelectedCandidateId] = useState('')
  const [location, setLocation] = useState<ConfirmedLocation | null>(null)
  const [places, setPlaces] = useState<NearbyPlace[]>([])
  const [enabledCategories, setEnabledCategories] =
    useState<NearbyPlaceCategory[]>(PLACE_CATEGORIES)
  const [focusedPlaceId, setFocusedPlaceId] = useState<string | null>(null)
  const [geocodeLoading, setGeocodeLoading] = useState(true)
  const [geocodeAttempt, setGeocodeAttempt] = useState(0)
  const [confirming, setConfirming] = useState(false)
  const [placesLoading, setPlacesLoading] = useState(false)
  const [estimateLoading, setEstimateLoading] = useState(false)
  const [geocodeError, setGeocodeError] = useState('')
  const [placesError, setPlacesError] = useState('')
  const [estimateError, setEstimateError] = useState('')
  const [estimate, setEstimate] = useState<SearchRadiusEstimate | null>(null)
  const requestControllers = useRef({
    geocode: null as AbortController | null,
    places: null as AbortController | null,
    estimate: null as AbortController | null,
  })

  const cancelRequests = useCallback(() => {
    for (const controller of Object.values(requestControllers.current)) {
      controller?.abort()
    }
    requestControllers.current = { geocode: null, places: null, estimate: null }
  }, [])

  const startRequest = useCallback((kind: keyof typeof requestControllers.current) => {
    requestControllers.current[kind]?.abort()
    const controller = new AbortController()
    requestControllers.current[kind] = controller
    return controller
  }, [])

  const handleUnauthorized = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) signOut()
    },
    [signOut],
  )

  useEffect(() => {
    if (!token) return
    const controller = startRequest('geocode')
    void geocodeLocality({ city, state }, token, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return
        setCandidates(response.candidates)
        setSelectedCandidateId(
          response.candidates.length === 1 ? response.candidates[0].candidateId : '',
        )
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        handleUnauthorized(error)
        setCandidates([])
        setGeocodeError(getErrorMessage(error, 'Não foi possível consultar a localidade.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setGeocodeLoading(false)
      })
    return cancelRequests
  }, [cancelRequests, city, geocodeAttempt, handleUnauthorized, startRequest, state, token])

  const retryCandidates = () => {
    setGeocodeLoading(true)
    setGeocodeError('')
    setCandidates([])
    setSelectedCandidateId('')
    setLocation(null)
    setPlaces([])
    setEstimate(null)
    setEstimateError('')
    setGeocodeAttempt((attempt) => attempt + 1)
  }

  const loadPlaces = useCallback(
    async (locationId: string) => {
      if (!token) return
      const controller = startRequest('places')
      setPlacesLoading(true)
      setPlacesError('')
      try {
        const response = await listNearbyPlaces(
          locationId,
          token,
          SERVICE_RADIUS_KM,
          controller.signal,
        )
        if (!controller.signal.aborted) setPlaces(response.places)
      } catch (error) {
        if (controller.signal.aborted) return
        handleUnauthorized(error)
        setPlacesError(getErrorMessage(error, 'Não foi possível consultar estabelecimentos próximos.'))
      } finally {
        if (!controller.signal.aborted) setPlacesLoading(false)
      }
    },
    [handleUnauthorized, startRequest, token],
  )

  const loadEstimate = useCallback(
    async () => {
      if (!simulationInput || !token) return
      const controller = startRequest('estimate')
      setEstimateLoading(true)
      setEstimateError('')
      setEstimate(null)
      try {
        const result = await requestSearchRadiusEstimate(
          simulationInput,
          token,
          controller.signal,
        )
        if (!controller.signal.aborted) setEstimate(result)
      } catch (error) {
        if (controller.signal.aborted) return
        handleUnauthorized(error)
        setEstimateError(getErrorMessage(error, 'Não foi possível calcular a simulação ilustrativa.'))
      } finally {
        if (!controller.signal.aborted) setEstimateLoading(false)
      }
    },
    [handleUnauthorized, simulationInput, startRequest, token],
  )

  const confirmLocation = async () => {
    if (!token || !selectedCandidateId) return
    const controller = startRequest('geocode')
    setConfirming(true)
    setGeocodeError('')
    setPlacesError('')
    setEstimateError('')
    setEstimate(null)

    try {
      const response = await geocodeLocality(
        { city, state, candidateId: selectedCandidateId },
        token,
        controller.signal,
      )
      if (controller.signal.aborted) return
      if (!response.confirmedLocation) {
        setGeocodeError('Não foi possível confirmar esta opção. Pesquise novamente.')
        return
      }

      setLocation(response.confirmedLocation)
      void loadPlaces(response.confirmedLocation.id)
      void loadEstimate()
    } catch (error) {
      if (controller.signal.aborted) return
      handleUnauthorized(error)
      setGeocodeError(getErrorMessage(error, 'Não foi possível confirmar esta localidade.'))
    } finally {
      if (!controller.signal.aborted) setConfirming(false)
    }
  }

  const visiblePlaces = useMemo(
    () => places.filter((place) => enabledCategories.includes(place.category)),
    [enabledCategories, places],
  )
  const focusedPlace = places.find((place) => place.id === focusedPlaceId) ?? null
  const radiusMeters = radiusMetersForEstimate(estimate)

  const toggleCategory = (category: NearbyPlaceCategory, checked: boolean) => {
    setEnabledCategories((current) =>
      checked
        ? Array.from(new Set([...current, category]))
        : current.filter((value) => value !== category),
    )
  }

  if (!token) {
    return (
      <section className="geolocation-panel" aria-labelledby="geolocation-heading">
        <div className="geolocation-panel-heading">
          <Compass size={18} aria-hidden="true" />
          <h2 id="geolocation-heading">Mapa e serviços públicos</h2>
        </div>
        <p className="geolocation-auth-note">
          Entre na sua conta para consultar o mapa e estabelecimentos públicos próximos à
          localidade genérica.
        </p>
        <Link className="question-back" to="/login">
          Entrar para consultar o mapa
        </Link>
      </section>
    )
  }

  return (
    <section className="geolocation-panel" aria-labelledby="geolocation-heading">
      <div className="geolocation-panel-heading">
        <Compass size={18} aria-hidden="true" />
        <div>
          <p className="question-step-kicker">Referência geográfica genérica</p>
          <h2 id="geolocation-heading">Mapa e serviços públicos próximos</h2>
        </div>
      </div>

      <p className="geolocation-privacy-note">
        A consulta externa recebe somente cidade e estado. O ponto representa uma referência
        municipal confirmada, não a localização de uma pessoa. Hospitais, unidades de saúde e
        delegacias são referências públicas e não indicam que alguém esteja nesses locais.
      </p>

      {simulationInput && (
        <p className="geolocation-simulation-note" role="note">
          {simulationDescription ??
            'A estimativa, quando disponível, é uma simulação acadêmica ilustrativa sem validade científica ou operacional.'}
        </p>
      )}

      {geocodeLoading ? (
        <GeolocationFeedback kind="loading" message="Consultando opções de localidade…" />
      ) : geocodeError ? (
        <GeolocationFeedback
          kind="error"
          message={geocodeError}
          onRetry={retryCandidates}
        />
      ) : !location ? (
        candidates.length === 0 ? (
          <GeolocationFeedback
            kind="info"
            message="Nenhuma opção municipal correspondente foi encontrada no Nominatim."
            onRetry={retryCandidates}
            retryLabel="Pesquisar novamente"
          />
        ) : (
          <div className="geolocation-confirm">
            <label className="question-label" htmlFor="geolocation-candidate">
              {candidates.length > 1
                ? 'Escolha e confirme a localidade correta'
                : 'Confirme a localidade encontrada'}
            </label>
            <select
              className="question-control"
              id="geolocation-candidate"
              value={selectedCandidateId}
              onChange={(event) => setSelectedCandidateId(event.target.value)}
            >
              <option value="">Selecione uma opção</option>
              {candidates.map((candidate) => (
                <option key={candidate.candidateId} value={candidate.candidateId}>
                  {candidate.label}
                </option>
              ))}
            </select>
            <button
              className="question-continue"
              type="button"
              disabled={!selectedCandidateId || confirming}
              aria-busy={confirming}
              onClick={() => void confirmLocation()}
            >
              {confirming ? 'Confirmando…' : 'Confirmar esta localidade'}
            </button>
          </div>
        )
      ) : (
        <>
          <p className="geolocation-confirmed" role="status">
            Localidade confirmada: <strong>{location.label}</strong>
          </p>
          {placesLoading && (
            <GeolocationFeedback
              kind="loading"
              message={`Consultando estabelecimentos públicos em até ${SERVICE_RADIUS_KM} km…`}
            />
          )}
          {placesError && (
            <GeolocationFeedback
              kind="error"
              message={placesError}
              onRetry={() => void loadPlaces(location.id)}
              busy={placesLoading}
            />
          )}
          {simulationInput && estimateLoading && (
            <GeolocationFeedback
              kind="loading"
              message="Calculando a simulação ilustrativa…"
            />
          )}
          {simulationInput && estimateError && (
            <GeolocationFeedback
              kind="error"
              message={estimateError}
              onRetry={() => void loadEstimate()}
              busy={estimateLoading}
            />
          )}
          {simulationInput && estimate && !estimate.available && (
            <GeolocationFeedback
              kind="info"
              message={`${estimate.unavailableReason ?? 'Estimativa indisponível.'} Nenhum círculo será desenhado.`}
            />
          )}

          <NearbyPlaceFilters
            enabledCategories={enabledCategories}
            onChange={toggleCategory}
          />

          <Suspense
            fallback={
              <div className="geolocation-map-frame geolocation-map-loading" role="status">
                Carregando o mapa…
              </div>
            }
          >
            <GeolocationMap
              location={location}
              places={visiblePlaces}
              radiusMeters={radiusMeters}
              focusedPlace={focusedPlace}
            />
          </Suspense>

          <GeolocationLegend estimate={estimate} />

          {places.length === 0 && (placesError || placesLoading) ? null : places.length === 0 ? (
            <GeolocationFeedback
              kind="info"
              message="Nenhum estabelecimento foi retornado pelo OpenStreetMap neste raio."
            />
          ) : visiblePlaces.length === 0 ? (
            <GeolocationFeedback
              kind="info"
              message="Nenhum resultado corresponde aos filtros selecionados."
            />
          ) : (
            <NearbyPlaceList
              places={visiblePlaces}
              onFocus={(place) => setFocusedPlaceId(place.id)}
            />
          )}

          <a
            className="geolocation-report-link"
            href="https://www.openstreetmap.org/fixthemap"
            target="_blank"
            rel="noopener noreferrer"
          >
            Reportar um problema no mapa
          </a>
        </>
      )}
    </section>
  )
}

export default GeolocationExplorer
