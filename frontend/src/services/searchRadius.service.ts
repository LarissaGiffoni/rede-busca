import { apiRequest } from './api'
import type {
  SearchRadiusCalculationInput,
  SearchRadiusEstimate,
} from '../types/searchRadius'

function formatLocalUtcOffset(dateString: string, timeString: string): string {
  const [year, month, day] = dateString.split('-').map(Number)
  const [hour, minute, second = 0] = timeString.split(':').map(Number)
  const local = new Date(year, month - 1, day, hour, minute, second)
  const offsetMinutes = -local.getTimezoneOffset()

  if (offsetMinutes === 0) return 'Z'

  const sign = offsetMinutes > 0 ? '+' : '-'
  const abs = Math.abs(offsetMinutes)
  const hours = String(Math.floor(abs / 60)).padStart(2, '0')
  const minutes = String(abs % 60).padStart(2, '0')
  return `${sign}${hours}:${minutes}`
}

export function resolveClientTimezone(dateString: string, timeString: string): string {
  try {
    const iana = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (iana) return iana
  } catch {
    // Fallback para deslocamento UTC local quando Intl não informa o fuso IANA
  }

  return formatLocalUtcOffset(dateString, timeString)
}

export async function requestSearchRadiusEstimate(
  input: SearchRadiusCalculationInput,
  token: string | undefined,
  signal?: AbortSignal,
): Promise<SearchRadiusEstimate> {
  const timezone =
    input.timezone ?? resolveClientTimezone(input.lastContactDate, input.lastContactTime)

  const response = await apiRequest<{ estimate?: SearchRadiusEstimate }>(
    '/api/search-radius/calculate',
    {
      method: 'POST',
      token,
      signal,
      body: JSON.stringify({
        lastContactDate: input.lastContactDate,
        lastContactTime: input.lastContactTime,
        likelyTransport: input.likelyTransport,
        timezone,
      }),
    },
  )

  if (!response?.estimate) {
    throw new Error('A resposta do cálculo demonstrativo está incompleta.')
  }

  return response.estimate
}
