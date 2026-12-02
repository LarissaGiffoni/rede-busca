import { apiRequest } from './api'
import type {
  PublicationDetailResponse,
  PublicationListFilters,
  PublicationListResponse,
} from '../types/publication'
import type { MissingPersonQuestionnaire, SensitiveAnswer } from '../types/questionnaire'

const optional = (text: string) => text.trim() || undefined
const sensitive = (answer: SensitiveAnswer) => answer.preferNotToSay ? undefined : optional(answer.value)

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
): Promise<{ id: string }> {
  const response = await apiRequest<{ publication?: { id?: string } }>('/api/publications', {
    method: 'POST',
    token,
    body: JSON.stringify(publicationPayload(answers)),
  })
  if (typeof response?.publication?.id !== 'string' || !response.publication.id) {
    throw new Error('A criação da publicação não foi confirmada.')
  }
  return { id: response.publication.id }
}

function buildPublicationsQuery(filters: PublicationListFilters): string {
  const params = new URLSearchParams()

  if (filters.page && filters.page > 1) params.set('page', String(filters.page))
  if (filters.limit) params.set('limit', String(filters.limit))
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.state?.trim()) params.set('state', filters.state.trim().toUpperCase())
  if (filters.city?.trim()) params.set('city', filters.city.trim())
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
    },
  )
}

export function getPublicationById(
  id: string,
  token?: string | null,
): Promise<PublicationDetailResponse> {
  return apiRequest<PublicationDetailResponse>(
    `/api/publications/${encodeURIComponent(id)}`,
    {
      method: 'GET',
      token: token ?? undefined,
    },
  )
}
