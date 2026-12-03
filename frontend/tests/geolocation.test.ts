import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createFictitiousDemoEstimateInput,
  kilometersToMeters,
  radiusMetersForEstimate,
} from '../src/components/geolocation/geolocationFormatters.ts'
import type { SearchRadiusEstimate } from '../src/types/searchRadius.ts'

function estimate(overrides: Partial<SearchRadiusEstimate>): SearchRadiusEstimate {
  return {
    available: false,
    status: 'insufficient-data',
    unavailableReason: 'Dados insuficientes para demonstração.',
    likelyTransport: 'unknown',
    transportLabel: 'Desconhecido',
    hypotheticalSpeedKmh: null,
    radiusKm: null,
    elapsedTime: {
      totalMilliseconds: 0,
      totalSeconds: 0,
      totalMinutes: 0,
      totalHours: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    },
    lastContactAt: '2026-01-01T12:00:00.000Z',
    timezone: 'UTC',
    referenceTime: '2026-01-01T12:00:00.000Z',
    maxElapsedHours: 24,
    isAcademicSimulation: true,
    warnings: [],
    ...overrides,
  }
}

test('converte quilômetros para metros e oculta círculos sem estimativa disponível', () => {
  assert.equal(kilometersToMeters(2.5), 2_500)
  assert.equal(radiusMetersForEstimate(estimate({ available: false, radiusKm: 2.5 })), null)
  assert.equal(radiusMetersForEstimate(estimate({ available: true, radiusKm: null })), null)
  assert.equal(radiusMetersForEstimate(estimate({ available: true, radiusKm: 3.25 })), 3_250)
  assert.throws(() => kilometersToMeters(Number.NaN), RangeError)
})

test('gera parâmetros exclusivamente sintéticos para a prévia acadêmica', () => {
  const input = createFictitiousDemoEstimateInput(new Date('2026-01-02T18:30:00.000Z'))
  assert.match(input.lastContactDate, /^\d{4}-\d{2}-\d{2}$/)
  assert.match(input.lastContactTime, /^\d{2}:\d{2}$/)
  assert.equal(input.likelyTransport, 'walking')
  assert.ok(input.timezone)
})
