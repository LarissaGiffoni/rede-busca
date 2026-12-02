import type { TransportMode } from './questionnaire'

export type PublicationStatus = 'OPEN' | 'LOCATED' | 'CLOSED'
export type PublicationVisibility = 'OWNER_ONLY' | 'PUBLIC_DEMO'

export interface PublicPublication {
  id: string
  personName: string
  age: number
  height: string | null
  physicalCharacteristics: string | null
  distinguishingMarks: string | null
  lastContactDate: string
  lastContactTime: string
  state: string
  city: string
  neighborhood: string
  clothing: string | null
  circumstances: string | null
  likelyTransport: TransportMode | null
  status: PublicationStatus
  visibility: PublicationVisibility
  isOwner: boolean
  photoUrl: string | null
  createdAt: string
}

export interface PaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
  hasMore: boolean
}

export interface PublicationListResponse {
  publications: PublicPublication[]
  pagination: PaginationMeta
  meta: {
    mode: 'demo' | 'owner-only' | 'restricted'
    availableStates: string[]
    availableCities: string[]
  }
}

export interface PublicationDetailResponse {
  publication: PublicPublication
}

export interface PublicationListFilters {
  page?: number
  limit?: number
  search?: string
  state?: string
  city?: string
  sort?: 'newest' | 'oldest'
}

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  OPEN: 'Em aberto',
  LOCATED: 'Localizado(a)',
  CLOSED: 'Encerrado',
}

export const TRANSPORT_LABELS: Record<TransportMode, string> = {
  walking: 'A pé',
  vehicle: 'Veículo',
  'public-transport': 'Transporte público',
  unknown: 'Desconhecido',
}

export const BRAZILIAN_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
  'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
  'SP', 'SE', 'TO',
] as const
