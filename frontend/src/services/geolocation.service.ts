import { apiRequest } from './api'
import type {
  ConfirmedLocation,
  GeocodeResponse,
  NearbyPlace,
  NearbyPlacesResponse,
} from '../types/geolocation'
import { NEARBY_PLACE_CATEGORY_LABELS } from '../types/geolocation'

const GEOLOCATION_TIMEOUT_MS = 45_000

function hasCoordinates(point: Pick<ConfirmedLocation, 'latitude' | 'longitude'> | null) {
  return point != null && Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180
}

function isNearbyPlace(place: NearbyPlace) {
  return hasCoordinates(place) && typeof place.id === 'string' &&
    (place.name === null || typeof place.name === 'string') &&
    (place.address === null || typeof place.address === 'string') &&
    Object.hasOwn(NEARBY_PLACE_CATEGORY_LABELS, place.category) &&
    Number.isFinite(place.distanceKm) && place.distanceKm >= 0
}

export async function geocodeLocality(
  input: { city: string; state: string; candidateId?: string },
  signal?: AbortSignal,
): Promise<GeocodeResponse> {
  const body = {
    city: input.city,
    state: input.state,
    ...(input.candidateId ? { candidateId: input.candidateId } : {}),
  }
  const response = await apiRequest<GeocodeResponse>('/api/geolocation/geocode', {
    method: 'POST',
    signal,
    timeoutMs: GEOLOCATION_TIMEOUT_MS,
    body: JSON.stringify(body),
  })

  if (
    !response ||
    !Array.isArray(response.candidates) ||
    !response.candidates.every(candidate => hasCoordinates(candidate) &&
      typeof candidate.candidateId === 'string' && typeof candidate.label === 'string') ||
    (response.confirmedLocation !== null && (!hasCoordinates(response.confirmedLocation) ||
      typeof response.confirmedLocation.id !== 'string' || typeof response.confirmedLocation.label !== 'string'))
  ) {
    throw new Error('A resposta de geocodificação está incompleta.')
  }
  return response
}

export async function listNearbyPlaces(
  locationId: string,
  radiusKm = 10,
  signal?: AbortSignal,
): Promise<NearbyPlacesResponse> {
  const response = await apiRequest<NearbyPlacesResponse>('/api/geolocation/nearby-places', {
    method: 'POST',
    signal,
    timeoutMs: GEOLOCATION_TIMEOUT_MS,
    body: JSON.stringify({ locationId, radiusKm }),
  })

  if (!response || !Array.isArray(response.places) || response.radiusKm !== radiusKm ||
    !response.places.every(isNearbyPlace)) {
    throw new Error('A resposta de estabelecimentos próximos está incompleta.')
  }
  return response
}
