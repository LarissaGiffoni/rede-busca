export type NearbyPlaceCategory = 'hospital' | 'health-unit' | 'police'

export interface GeocodeCandidate {
  candidateId: string
  city: string
  state: string
  label: string
  latitude: number
  longitude: number
}

export interface ConfirmedLocation {
  id: string
  city: string
  state: string
  label: string
  latitude: number
  longitude: number
}

export interface GeocodeResponse {
  candidates: GeocodeCandidate[]
  confirmedLocation: ConfirmedLocation | null
}

export interface NearbyPlace {
  id: string
  name: string | null
  category: NearbyPlaceCategory
  latitude: number
  longitude: number
  distanceKm: number
  address: string | null
}

export interface NearbyPlacesResponse {
  places: NearbyPlace[]
  radiusKm: number
}

export const NEARBY_PLACE_CATEGORY_LABELS: Record<NearbyPlaceCategory, string> = {
  hospital: 'Hospital',
  'health-unit': 'Unidade de saúde',
  police: 'Delegacia',
}
