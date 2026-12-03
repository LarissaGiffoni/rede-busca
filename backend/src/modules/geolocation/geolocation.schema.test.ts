import assert from 'node:assert/strict';
import { test } from 'node:test';
import { geocodeRequestSchema, nearbyPlacesRequestSchema } from './geolocation.schema';

test('valida exclusivamente localidade municipal e UF brasileiras', () => {
  assert.deepEqual(geocodeRequestSchema.safeParse({ city: ' Campinas ', state: 'SP' }).data, {
    city: 'Campinas',
    state: 'SP',
  });
  assert.equal(geocodeRequestSchema.safeParse({ city: 'São Paulo', state: 'SP' }).success, true);

  for (const input of [
    { city: 'Rua Fictícia, 123', state: 'SP' },
    { city: '1.234', state: 'SP' },
    { city: 'Campinas', state: 'São Paulo' },
    { city: 'Campinas', state: 'SP', personName: 'Pessoa fictícia' },
  ]) {
    assert.equal(geocodeRequestSchema.safeParse(input).success, false);
  }
});

test('aceita somente identificador de candidato e raio de consulta de até 10 km', () => {
  assert.equal(
    geocodeRequestSchema.safeParse({
      city: 'Campinas',
      state: 'SP',
      candidateId: '123456',
    }).success,
    true,
  );
  assert.deepEqual(nearbyPlacesRequestSchema.safeParse({
    locationId: '00000000-0000-4000-8000-000000000101',
  }).data, {
    locationId: '00000000-0000-4000-8000-000000000101',
    radiusKm: 10,
  });
  assert.equal(
    nearbyPlacesRequestSchema.safeParse({
      locationId: '00000000-0000-4000-8000-000000000101',
      radiusKm: 10.1,
    }).success,
    false,
  );
  assert.equal(
    nearbyPlacesRequestSchema.safeParse({
      locationId: '00000000-0000-4000-8000-000000000101',
      latitude: -23.5,
      longitude: -46.6,
    }).success,
    false,
  );
});
