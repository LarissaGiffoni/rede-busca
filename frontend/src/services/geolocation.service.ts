import { apiRequest } from './api'
import type {
  GeocodeResponse,
  NearbyPlacesResponse,
} from '../types/geolocation'

export async function geocodeLocality(
  input: { city: string; state: string; candidateId?: string },
  token: string | undefined,
  signal?: AbortSignal,
): Promise<GeocodeResponse> {
  const body = {
    city: input.city,
    state: input.state,
    ...(input.candidateId ? { candidateId: input.candidateId } : {}),
  }
  const response = await apiRequest<GeocodeResponse>('/api/geolocation/geocode', {
    method: 'POST',
    token,
    signal,
    body: JSON.stringify(body),
  })

  if (
    !response ||
    !Array.isArray(response.candidates) ||
    !('confirmedLocation' in response)
  ) {
    throw new Error('A resposta de geocodificação está incompleta.')
  }
  return response
}

export async function listNearbyPlaces(
  locationId: string,
  token: string | undefined,
  radiusKm = 10,
  signal?: AbortSignal,
): Promise<NearbyPlacesResponse> {
  const response = await apiRequest<NearbyPlacesResponse>('/api/geolocation/nearby-places', {
    method: 'POST',
    token,
    signal,
    body: JSON.stringify({ locationId, radiusKm }),
  })

  if (!response || !Array.isArray(response.places) || response.radiusKm !== radiusKm) {
    throw new Error('A resposta de estabelecimentos próximos está incompleta.')
  }
  return response
}
