import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateSearchRadiusSchema } from './search-radius.schema';

const validPayload = {
  lastContactDate: '2026-12-01',
  lastContactTime: '14:30',
  likelyTransport: 'walking',
  timezone: 'America/Sao_Paulo',
};

test('aceita payload mínimo válido e fuso horário opcional', () => {
  const withoutTimezone = calculateSearchRadiusSchema.safeParse({
    lastContactDate: '2026-12-01',
    lastContactTime: '14:30',
    likelyTransport: 'vehicle',
  });
  assert.equal(withoutTimezone.success, true);

  const withSecondsAndOffset = calculateSearchRadiusSchema.safeParse({
    ...validPayload,
    lastContactTime: '14:30:45',
    likelyTransport: 'public-transport',
    timezone: '-03:00',
  });
  assert.equal(withSecondsAndOffset.success, true);

  const withUtcZ = calculateSearchRadiusSchema.safeParse({
    ...validPayload,
    likelyTransport: 'unknown',
    timezone: 'Z',
  });
  assert.equal(withUtcZ.success, true);
});

test('rejeita campos obrigatórios ausentes', () => {
  assert.equal(calculateSearchRadiusSchema.safeParse({}).success, false);
  assert.equal(
    calculateSearchRadiusSchema.safeParse({
      lastContactTime: '14:30',
      likelyTransport: 'walking',
    }).success,
    false,
  );
  assert.equal(
    calculateSearchRadiusSchema.safeParse({
      lastContactDate: '2026-12-01',
      likelyTransport: 'walking',
    }).success,
    false,
  );
  assert.equal(
    calculateSearchRadiusSchema.safeParse({
      lastContactDate: '2026-12-01',
      lastContactTime: '14:30',
    }).success,
    false,
  );
});

test('rejeita datas, horários, transportes e fusos inválidos', () => {
  const invalidPayloads = [
    { ...validPayload, lastContactDate: '2023-02-29' },
    { ...validPayload, lastContactDate: '2026-13-01' },
    { ...validPayload, lastContactDate: '01/12/2026' },
    { ...validPayload, lastContactTime: '24:00' },
    { ...validPayload, lastContactTime: '12:60' },
    { ...validPayload, lastContactTime: 'meio-dia' },
    { ...validPayload, likelyTransport: 'airplane' },
    { ...validPayload, likelyTransport: '' },
    { ...validPayload, timezone: 'Fuso/Inexistente' },
    { ...validPayload, timezone: '+25:00' },
    { ...validPayload, timezone: '-13:00' },
    { ...validPayload, timezone: '   ' },
  ];

  for (const payload of invalidPayloads) {
    assert.equal(calculateSearchRadiusSchema.safeParse(payload).success, false);
  }
});

test('rejeita campos extras ou dados sensíveis não permitidos', () => {
  const sensitivePayloads = [
    { ...validPayload, personName: 'Pessoa Fictícia' },
    { ...validPayload, lastKnownAddress: 'Rua Fictícia, 100' },
    { ...validPayload, latitude: -23.55, longitude: -46.63 },
    { ...validPayload, coordinates: [-23.55, -46.63] },
  ];

  for (const payload of sensitivePayloads) {
    assert.equal(calculateSearchRadiusSchema.safeParse(payload).success, false);
  }
});
