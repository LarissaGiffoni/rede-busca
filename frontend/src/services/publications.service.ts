import { ApiError, apiRequest } from './api'
import { isPublicationPhotoPath } from '../types/publication'
import type {
  PublicationDetailResponse,
  PublicationListFilters,
  PublicationListResponse,
  PublicationStatus,
} from '../types/publication'
import type { MissingPersonQuestionnaire, SensitiveAnswer } from '../types/questionnaire'

const optional = (text: string) => text.trim() || undefined
const sensitive = (answer: SensitiveAnswer) => answer.preferNotToSay ? undefined : optional(answer.value)
const PUBLICATIONS_TIMEOUT_MS = 25_000

export function publicationPayload(answers: MissingPersonQuestionnaire) {
  const age = answers.age.trim() ? Number(answers.age) : undefined
  return {
    personName: answers.personName.trim(),
    age,
    height: optional(answers.height),
    physicalCharacteristics: optional(answers.physicalCharacteristics),
    distinguishingMarks: optional(answers.distinguishingMarks),
    clothing: optional(answers.clothing),
    circumstances: optional(answers.circumstances),
    lastContactDate: answers.lastContactDate,
    lastContactTime: answers.lastContactTime,
    state: answers.state,
    city: answers.city,
    neighborhood: answers.neighborhood,
    likelyTransport: answers.likelyTransport || undefined,
    privateDetails: {
      lastKnownAddress: optional(answers.lastKnownAddress),
      healthConditions: sensitive(answers.healthConditions),
      healthConditionsPreferNotToSay: answers.healthConditions.preferNotToSay,
      continuousMedication: sensitive(answers.continuousMedication),
      continuousMedicationPreferNotToSay: answers.continuousMedication.preferNotToSay,
      mobilityDifficulty: sensitive(answers.mobilityDifficulty),
      mobilityDifficultyPreferNotToSay: answers.mobilityDifficulty.preferNotToSay,
      memoryOrDisorientation: sensitive(answers.memoryOrDisorientation),
      memoryOrDisorientationPreferNotToSay: answers.memoryOrDisorientation.preferNotToSay,
      disappearanceHistory: sensitive(answers.disappearanceHistory),
      disappearanceHistoryPreferNotToSay: answers.disappearanceHistory.preferNotToSay,
      otherRelevantInformation: sensitive(answers.otherRelevantInformation),
      otherRelevantInformationPreferNotToSay: answers.otherRelevantInformation.preferNotToSay,
      informantName: optional(answers.informantName),
      relationship: optional(answers.relationship),
      contactPhone: optional(answers.contactPhone),
      hasPoliceReport: answers.hasPoliceReport || undefined,
      policeReportNumber: answers.hasPoliceReport === 'yes' ? optional(answers.policeReportNumber) : undefined,
      responsibilityConfirmed: answers.responsibilityConfirmed,
      legalGuardianConsent: age !== undefined && age < 18 ? answers.legalGuardianConsent : undefined,
    },
  }
}

export async function publishQuestionnaire(
  answers: MissingPersonQuestionnaire,
  token: string,
  photos: readonly File[] = [],
): Promise<{ id: string }> {
  let body: string | FormData = JSON.stringify(publicationPayload(answers))
  if (photos.length) {
    const form = new FormData()
    form.set('publication', body)
    for (const photo of photos) form.append('photos', photo)
    body = form
  }
  const response = await apiRequest<{ publication?: { id?: string } }>('/api/publications', {
    method: 'POST',
    token,
    body,
  })
  if (typeof response?.publication?.id !== 'string' || !response.publication.id) {
    throw new Error('A criação da publicação não foi confirmada.')
  }
  return { id: response.publication.id }
}

function buildPublicationsQuery(filters: PublicationListFilters): string {
  const params = new URLSearchParams()

  if (filters.demo) params.set('demo', 'true')
  if (filters.page && filters.page > 1) params.set('page', String(filters.page))
  if (filters.limit) params.set('limit', String(filters.limit))
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.state?.trim()) params.set('state', filters.state.trim().toUpperCase())
  if (filters.city?.trim()) params.set('city', filters.city.trim())
  if (filters.status) params.set('status', filters.status)
  if (filters.sort) params.set('sort', filters.sort)

  const queryString = params.toString()
  return queryString ? `?${queryString}` : ''
}

export function listPublications(
  filters: PublicationListFilters = {},
  token?: string | null,
): Promise<PublicationListResponse> {
  return apiRequest<PublicationListResponse>(
    `/api/publications${buildPublicationsQuery(filters)}`,
    {
      method: 'GET',
      token: token ?? undefined,
      timeoutMs: PUBLICATIONS_TIMEOUT_MS,
    },
  )
}

export function listMyPublications(
  filters: PublicationListFilters = {},
  token: string,
): Promise<PublicationListResponse> {
  return apiRequest<PublicationListResponse>(
    `/api/publications/mine${buildPublicationsQuery(filters)}`,
    {
      method: 'GET',
      token,
      timeoutMs: PUBLICATIONS_TIMEOUT_MS,
    },
  )
}

export async function getPublicationById(
  id: string,
  token?: string | null,
): Promise<PublicationDetailResponse> {
  const path = `/api/publications/${encodeURIComponent(id)}`
  try {
    return await apiRequest<PublicationDetailResponse>(path, { token: token ?? undefined })
  } catch (error) {
    if (token && error instanceof ApiError && error.status === 401) {
      return apiRequest<PublicationDetailResponse>(path)
    }
    throw error
  }
}

export async function getPublicationPhoto(path: string, token: string | undefined, signal: AbortSignal) {
  if (!isPublicationPhotoPath(path)) {
    throw new Error('Caminho da fotografia inválido.')
  }
  try {
    return await apiRequest(path, { token, signal, cache: 'no-store' }, 'blob')
  } catch (error) {
    if (token && error instanceof ApiError && error.status === 401) {
      return apiRequest(path, { signal, cache: 'no-store' }, 'blob')
    }
    throw error
  }
}

export function changePublicationStatus(id: string, status: PublicationStatus, token: string) {
  return apiRequest<{ publication: { id: string; status: PublicationStatus } }>(
    `/api/publications/${encodeURIComponent(id)}/status`,
    { method: 'PATCH', token, body: JSON.stringify({ status }) },
  )
}

export function updatePublicationVisibility(
  id: string, token: string,
  body: { action: 'revoke' } | { action: 'request'; consent: true; publishPhotos: boolean },
) {
  return apiRequest<{ message: string }>(`/api/publications/${encodeURIComponent(id)}/visibility`, {
    method: 'PATCH', token, body: JSON.stringify(body),
  })
}

export function listPublicationReviews(page: number, token: string, signal: AbortSignal) {
  return apiRequest<PublicationListResponse>(`/api/publications/review-queue?page=${page}`, {
    token,
    signal,
    timeoutMs: PUBLICATIONS_TIMEOUT_MS,
  })
}

export function decidePublicationReview(id: string, requestId: string, decision: 'approve' | 'reject', token: string) {
  return apiRequest<{ message: string }>(`/api/publications/${encodeURIComponent(id)}/review`, {
    method: 'PATCH', token, timeoutMs: PUBLICATIONS_TIMEOUT_MS, body: JSON.stringify(
      decision === 'approve' ? { requestId, decision, authorizationVerified: true } : { requestId, decision },
    ),
  })
}
