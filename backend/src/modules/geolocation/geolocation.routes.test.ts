import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { createAuthToken } from '../auth/auth.jwt';
import geolocationRoutes from './geolocation.routes';
import {
  geolocationService,
  GeolocationProviderTimeoutError,
  GeolocationProviderUnavailableError,
  GeolocationInvalidProviderResponseError,
} from './geolocation.service';

test('endpoints de geolocalização aceitam acesso anônimo e validam somente payloads permitidos', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/geolocation', geolocationRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))));

  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/geolocation`;
  const post = (path: string, body: unknown, token?: string) =>
    fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  const token = createAuthToken('usuario-ficticio');

  assert.equal((await post('/geocode', { city: 'Campinas', state: 'SP', latitude: 1 })).status, 400);
  assert.equal((await post('/nearby-places', {
    locationId: '00000000-0000-4000-8000-000000000101',
  }, 'token-inválido')).status, 401);

  const withPrivateFields = await post(
    '/geocode',
    { city: 'Campinas', state: 'SP', personName: 'Pessoa fictícia', address: 'Rua fictícia, 10' },
    token,
  );
  assert.equal(withPrivateFields.status, 400);
  assert.equal((await withPrivateFields.json()).error, 'Dados inválidos');

  const arbitraryCoordinates = await post(
    '/nearby-places',
    { latitude: -23.55, longitude: -46.63, radiusKm: 2 },
    token,
  );
  assert.equal(arbitraryCoordinates.status, 400);

  const locationId = '00000000-0000-4000-8000-000000000101';
  const places = [{ id: 'node/1', name: 'Hospital Fictício', category: 'hospital' as const,
    latitude: -23.55, longitude: -46.63, distanceKm: 0.1, address: null }];
  const nearbyMock = t.mock.method(geolocationService, 'nearbyPlaces', async () => ({ places, radiusKm: 10 }));
  const success = await post('/nearby-places', { locationId });
  assert.equal(success.status, 200);
  assert.deepEqual(await success.json(), { places, radiusKm: 10 });
  for (const [error, status] of [
    [new GeolocationProviderTimeoutError('private provider payload'), 504],
    [new GeolocationProviderUnavailableError('private provider payload'), 503],
    [new GeolocationInvalidProviderResponseError('private provider payload'), 502],
  ] as const) {
    nearbyMock.mock.mockImplementation(async () => { throw error; });
    const failure = await post('/nearby-places', { locationId }, token);
    assert.equal(failure.status, status);
    assert.equal(JSON.stringify(await failure.json()).includes('private provider payload'), false);
  }
});
