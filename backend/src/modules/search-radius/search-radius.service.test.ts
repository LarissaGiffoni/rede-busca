import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ACADEMIC_LIMITATION_WARNINGS,
  HYPOTHETICAL_SPEEDS_KMH,
} from './search-radius.constants';
import {
  calculateSearchRadius,
  FutureLastContactError,
} from './search-radius.service';

const fixedClock = (iso: string) => () => new Date(iso);

test('calcula raio demonstrativo para deslocamento a pé (4 km/h)', () => {
  const estimate = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '12:00',
      likelyTransport: 'walking',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T15:00:00.000Z'),
  );

  assert.equal(estimate.available, true);
  assert.equal(estimate.status, 'available');
  assert.equal(estimate.unavailableReason, null);
  assert.equal(estimate.likelyTransport, 'walking');
  assert.equal(estimate.transportLabel, 'A pé');
  assert.equal(estimate.hypotheticalSpeedKmh, HYPOTHETICAL_SPEEDS_KMH.walking);
  assert.equal(estimate.hypotheticalSpeedKmh, 4);
  assert.equal(estimate.elapsedTime.totalHours, 3);
  assert.equal(estimate.elapsedTime.hours, 3);
  assert.equal(estimate.elapsedTime.minutes, 0);
  assert.equal(estimate.radiusKm, 12);
  assert.equal(estimate.referenceTime, '2026-12-01T15:00:00.000Z');
  assert.equal(estimate.isAcademicSimulation, true);
  assert.deepEqual(estimate.warnings, [...ACADEMIC_LIMITATION_WARNINGS]);
});

test('calcula raio demonstrativo para deslocamento em veículo (40 km/h)', () => {
  const estimate = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '10:00',
      likelyTransport: 'vehicle',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T12:30:00.000Z'),
  );

  assert.equal(estimate.available, true);
  assert.equal(estimate.hypotheticalSpeedKmh, 40);
  assert.equal(estimate.elapsedTime.totalHours, 2.5);
  assert.equal(estimate.elapsedTime.hours, 2);
  assert.equal(estimate.elapsedTime.minutes, 30);
  assert.equal(estimate.radiusKm, 100);
});

test('calcula raio demonstrativo para transporte público (25 km/h)', () => {
  const estimate = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '08:00',
      likelyTransport: 'public-transport',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T10:00:00.000Z'),
  );

  assert.equal(estimate.available, true);
  assert.equal(estimate.hypotheticalSpeedKmh, 25);
  assert.equal(estimate.elapsedTime.totalHours, 2);
  assert.equal(estimate.radiusKm, 50);
});

test('informa ausência de dados suficientes quando deslocamento é desconhecido', () => {
  const estimate = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '14:00',
      likelyTransport: 'unknown',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T16:00:00.000Z'),
  );

  assert.equal(estimate.available, false);
  assert.equal(estimate.status, 'insufficient-data');
  assert.equal(estimate.likelyTransport, 'unknown');
  assert.equal(estimate.hypotheticalSpeedKmh, null);
  assert.equal(estimate.radiusKm, null);
  assert.equal(estimate.elapsedTime.totalHours, 2);
  assert.match(estimate.unavailableReason ?? '', /dados suficientes|desconhecido/i);
});

test('aceita tempo decorrido igual a zero retornando raio zero', () => {
  const estimate = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '16:00:00',
      likelyTransport: 'walking',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T16:00:00.000Z'),
  );

  assert.equal(estimate.available, true);
  assert.equal(estimate.status, 'available');
  assert.equal(estimate.elapsedTime.totalMilliseconds, 0);
  assert.equal(estimate.elapsedTime.totalHours, 0);
  assert.equal(estimate.radiusKm, 0);
});

test('calcula tempo decorrido fracionário sem arredondamento prematuro', () => {
  const estimate15Min = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '15:45',
      likelyTransport: 'walking',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T16:00:00.000Z'),
  );

  assert.equal(estimate15Min.available, true);
  assert.equal(estimate15Min.elapsedTime.totalMinutes, 15);
  assert.equal(estimate15Min.elapsedTime.totalHours, 0.25);
  assert.equal(estimate15Min.radiusKm, 1);

  const estimate20Min = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '15:40',
      likelyTransport: 'walking',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T16:00:00.000Z'),
  );

  assert.ok(Math.abs((estimate20Min.radiusKm ?? 0) - 4 / 3) < 1e-12);
});

test('aceita exatamente 24 horas e marca indisponível acima de 24 horas sem limitar resultado', () => {
  const exact24h = calculateSearchRadius(
    {
      lastContactDate: '2026-11-30',
      lastContactTime: '16:00',
      likelyTransport: 'walking',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T16:00:00.000Z'),
  );

  assert.equal(exact24h.available, true);
  assert.equal(exact24h.status, 'available');
  assert.equal(exact24h.elapsedTime.totalHours, 24);
  assert.equal(exact24h.radiusKm, 96);

  const over24h = calculateSearchRadius(
    {
      lastContactDate: '2026-11-30',
      lastContactTime: '15:59',
      likelyTransport: 'vehicle',
      timezone: 'UTC',
    },
    fixedClock('2026-12-01T16:00:00.000Z'),
  );

  assert.equal(over24h.available, false);
  assert.equal(over24h.status, 'window-exceeded');
  assert.equal(over24h.radiusKm, null);
  assert.equal(over24h.hypotheticalSpeedKmh, 40);
  assert.equal(over24h.elapsedTime.hours, 24);
  assert.equal(over24h.elapsedTime.minutes, 1);
  assert.match(over24h.unavailableReason ?? '', /24 horas/);
});

test('converte corretamente fusos horários IANA e offsets UTC com virada de dia', () => {
  // 2026-12-01 23:00 em America/Sao_Paulo (-03:00) == 2026-12-02 02:00:00Z
  const saoPauloEstimate = calculateSearchRadius(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '23:00',
      likelyTransport: 'public-transport',
      timezone: 'America/Sao_Paulo',
    },
    fixedClock('2026-12-02T03:30:00.000Z'),
  );

  assert.equal(saoPauloEstimate.lastContactAt, '2026-12-02T02:00:00.000Z');
  assert.equal(saoPauloEstimate.elapsedTime.totalHours, 1.5);
  assert.equal(saoPauloEstimate.radiusKm, 37.5);

  // 2026-12-02 01:00 em +02:00 == 2026-12-01 23:00:00Z
  const offsetEstimate = calculateSearchRadius(
    {
      lastContactDate: '2026-12-02',
      lastContactTime: '01:00',
      likelyTransport: 'walking',
      timezone: '+02:00',
    },
    fixedClock('2026-12-02T00:30:00.000Z'),
  );

  assert.equal(offsetEstimate.lastContactAt, '2026-12-01T23:00:00.000Z');
  assert.equal(offsetEstimate.elapsedTime.totalHours, 1.5);
  assert.equal(offsetEstimate.radiusKm, 6);
});

test('rejeita data ou horário futuro considerando fuso horário', () => {
  assert.throws(
    () =>
      calculateSearchRadius(
        {
          lastContactDate: '2026-12-02',
          lastContactTime: '08:00',
          likelyTransport: 'walking',
          timezone: 'UTC',
        },
        fixedClock('2026-12-01T18:00:00.000Z'),
      ),
    (error: unknown) =>
      error instanceof FutureLastContactError && error.field === 'lastContactDate',
  );

  // 16:00 em -03:00 == 19:00Z, que é futuro em relação a 18:30Z no mesmo dia
  assert.throws(
    () =>
      calculateSearchRadius(
        {
          lastContactDate: '2026-12-01',
          lastContactTime: '16:00',
          likelyTransport: 'vehicle',
          timezone: '-03:00',
        },
        fixedClock('2026-12-01T18:30:00.000Z'),
      ),
    (error: unknown) =>
      error instanceof FutureLastContactError && error.field === 'lastContactTime',
  );
});
