import type { TransportMode } from './questionnaire'

export type SearchRadiusStatus = 'available' | 'insufficient-data' | 'window-exceeded'

export type ElapsedTimeBreakdown = {
  totalMilliseconds: number
  totalSeconds: number
  totalMinutes: number
  totalHours: number
  hours: number
  minutes: number
  seconds: number
}

export type SearchRadiusEstimate = {
  available: boolean
  status: SearchRadiusStatus
  unavailableReason: string | null
  likelyTransport: TransportMode
  transportLabel: string
  hypotheticalSpeedKmh: number | null
  radiusKm: number | null
  elapsedTime: ElapsedTimeBreakdown
  lastContactAt: string
  timezone: string
  referenceTime: string
  maxElapsedHours: number
  isAcademicSimulation: true
  warnings: string[]
}

export type SearchRadiusCalculationInput = {
  lastContactDate: string
  lastContactTime: string
  likelyTransport: TransportMode
  timezone?: string
}
