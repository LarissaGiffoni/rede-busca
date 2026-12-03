import type { SearchRadiusCalculationInput, SearchRadiusEstimate } from '../../types/searchRadius'

const DEMO_ELAPSED_MINUTES = 30

export function kilometersToMeters(kilometers: number): number {
  if (!Number.isFinite(kilometers) || kilometers < 0) {
    throw new RangeError('A distância em quilômetros deve ser um valor finito não negativo.')
  }
  return kilometers * 1_000
}

export function radiusMetersForEstimate(
  estimate: SearchRadiusEstimate | null,
): number | null {
  if (!estimate?.available || estimate.radiusKm === null) return null
  return kilometersToMeters(estimate.radiusKm)
}

export function createFictitiousDemoEstimateInput(now = new Date()): SearchRadiusCalculationInput {
  const simulatedContact = new Date(now.getTime() - DEMO_ELAPSED_MINUTES * 60_000)
  const pad = (value: number) => String(value).padStart(2, '0')
  const lastContactDate = [
    simulatedContact.getFullYear(),
    pad(simulatedContact.getMonth() + 1),
    pad(simulatedContact.getDate()),
  ].join('-')
  const lastContactTime = `${pad(simulatedContact.getHours())}:${pad(simulatedContact.getMinutes())}`
  let timezone = 'UTC'
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    timezone = 'UTC'
  }

  return {
    lastContactDate,
    lastContactTime,
    likelyTransport: 'walking',
    timezone,
  }
}
