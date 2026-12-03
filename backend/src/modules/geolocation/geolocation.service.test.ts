import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateHaversineDistanceKm,
  buildOverpassQuery,
  GeolocationInvalidProviderResponseError,
  GeolocationLocationExpiredError,
  GeolocationProviderTimeoutError,
  GeolocationProviderUnavailableError,
  GeolocationService,
  NominatimRequestGate,
  type GeolocationProviderConfig,
} from './geolocation.service';

const config: GeolocationProviderConfig = {
  nominatimBaseUrl: 'https://nominatim.example.test',
  overpassUrl: 'https://overpass.example.test/api/interpreter',
  userAgent: 'RedeBusca-test/1.0',
  timeoutMs: 8_000,
};

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function nominatimItem(overrides: Record<string, unknown> = {}) {
  return {
    place_id: 123,
    lat: '-23.5505',
    lon: '-46.6333',
    display_name: 'Rua privada fictícia, 999, Campinas, São Paulo, Brasil',
    address: {
      city: 'Campinas',
      state: 'São Paulo',
      country_code: 'br',
      road: 'Rua privada fictícia',
      house_number: '999',
    },
    ...overrides,
  };
}

test('geocodifica apenas cidade e estado e não retorna o endereço completo do provedor', async () => {
  let requestedUrl = '';
  let requestInit: RequestInit | undefined;
  const service = new GeolocationService({
    getConfig: () => config,
    fetcher: async (input, init) => {
      requestedUrl = String(input);
      requestInit = init;
      return response([nominatimItem()]);
    },
  });

  const result = await service.geocode({ city: 'Campinas', state: 'SP' });
  const url = new URL(requestedUrl);
  assert.equal(url.searchParams.get('city'), 'Campinas');
  assert.equal(url.searchParams.get('state'), 'São Paulo');
  assert.equal(url.searchParams.get('countrycodes'), 'br');
  assert.deepEqual([...url.searchParams.keys()].sort(), [
    'accept-language',
    'addressdetails',
    'city',
    'country',
    'countrycodes',
    'format',
    'limit',
    'state',
  ]);
  assert.equal(new Headers(requestInit?.headers).get('User-Agent'), 'RedeBusca-test/1.0');
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].latitude, -23.5505);
  assert.equal(result.candidates[0].longitude, -46.6333);
  assert.equal(result.candidates[0].label, 'Campinas, São Paulo, Brasil');
  assert.equal(JSON.stringify(result).includes('Rua privada fictícia'), false);

  const confirmed = await service.geocode({
    city: 'Campinas',
    state: 'SP',
    candidateId: '123',
  });
  assert.equal(confirmed.confirmedLocation?.latitude, -23.5505);
  assert.match(confirmed.confirmedLocation?.id ?? '', /^[0-9a-f-]{36}$/i);
});

test('retorna lista vazia quando Nominatim não encontra localidade correspondente', async () => {
  const service = new GeolocationService({
    getConfig: () => config,
    fetcher: async () => response([]),
  });
  const result = await service.geocode({ city: 'Campinas', state: 'SP' });
  assert.deepEqual(result, { candidates: [], confirmedLocation: null });
});

test('descarta respostas externas inválidas e localidades fora do Brasil ou divergentes', async () => {
  const invalidService = new GeolocationService({
    getConfig: () => config,
    fetcher: async () => response({ invalid: true }),
  });
  await assert.rejects(
    invalidService.geocode({ city: 'Campinas', state: 'SP' }),
    GeolocationInvalidProviderResponseError,
  );

  const mismatchService = new GeolocationService({
    getConfig: () => config,
    fetcher: async () =>
      response([
        nominatimItem({ address: { city: 'Santos', state: 'São Paulo', country_code: 'br' } }),
        nominatimItem({ address: { city: 'Campinas', state: 'São Paulo', country_code: 'us' } }),
        nominatimItem({ lat: '999', address: { city: 'Campinas', state: 'São Paulo', country_code: 'br' } }),
      ]),
  });
  assert.deepEqual(
    await mismatchService.geocode({ city: 'Campinas', state: 'SP' }),
    { candidates: [], confirmedLocation: null },
  );
});

test('converte a resposta Overpass, classifica categorias, calcula distância e limita raio em metros', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const service = new GeolocationService({
    getConfig: () => config,
    fetcher: async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.includes('nominatim')) return response([nominatimItem()]);
      return response({
        elements: [
          {
            type: 'node',
            id: 1,
            lat: -23.55,
            lon: -46.63,
            tags: {
              amenity: 'hospital',
              name: 'Hospital Fictício',
              'addr:street': 'Rua Fictícia',
              'addr:housenumber': '10',
              'addr:city': 'Cidade Fictícia',
            },
          },
          {
            type: 'way',
            id: 2,
            center: { lat: -23.56, lon: -46.63 },
            tags: { amenity: 'police', name: 'Delegacia Fictícia' },
          },
          {
            type: 'node',
            id: 3,
            lat: -23.57,
            lon: -46.63,
            tags: { amenity: 'clinic' },
          },
          {
            type: 'relation',
            id: 4,
            center: { lat: -23.565, lon: -46.63 },
            tags: { healthcare: 'hospital', name: 'Unidade Fictícia' },
          },
          {
            type: 'node',
            id: 5,
            lat: -23.8,
            lon: -46.63,
            tags: { amenity: 'hospital', name: 'Hospital distante fictício' },
          },
        ],
      });
    },
  });

  const { candidates } = await service.geocode({ city: 'Campinas', state: 'SP' });
  const confirmed = await service.geocode({
    city: 'Campinas',
    state: 'SP',
    candidateId: candidates[0].candidateId,
  });
  const locationId = confirmed.confirmedLocation?.id;
  assert.ok(locationId);
  const result = await service.nearbyPlaces({ locationId, radiusKm: 2.5 });

  assert.equal(result.radiusKm, 2.5);
  assert.deepEqual(result.places.map((place) => place.category), [
    'hospital',
    'police',
    'hospital',
    'health-unit',
  ]);
  assert.deepEqual(result.places.map((place) => place.id), [
    'node/1',
    'way/2',
    'relation/4',
    'node/3',
  ]);
  assert.equal(result.places[0].name, 'Hospital Fictício');
  assert.equal(result.places[0].address, 'Rua Fictícia 10 · Cidade Fictícia');
  assert.equal(result.places[3].name, null);
  assert.ok(result.places.every((place) => place.distanceKm <= 2.5));

  const overpassCall = calls.find((call) => call.url.includes('overpass'));
  const query = new URL(overpassCall!.url).searchParams.get('data') ?? '';
  assert.match(query, /around:2500,-23\.5505,-46\.6333/);
  assert.match(query, /out body center;/);
  assert.doesNotMatch(query, /out.*tags/);
  assert.match(query, /timeout:6/);
  assert.equal(query.includes('personName'), false);
  assert.equal(query.includes('Rua privada fictícia'), false);
  assert.equal(new Headers(overpassCall?.init?.headers).get('User-Agent'), 'RedeBusca-test/1.0');
  assert.equal(overpassCall?.init?.redirect, 'error');
});

test('consulta inclui coordenadas dos nós e centros sem truncar antes de ordenar por distância', () => {
  const query = buildOverpassQuery(-23.55, -46.63, 10_000);
  assert.ok(query.endsWith('out body center;'));
  assert.doesNotMatch(query, /out.*40/);
});

test('falhas Overpass não viram resultados vazios em cache e permitem recuperação limitada', async () => {
  for (const failure of [
    () => response({}, 502),
    () => response({}, 429),
    () => response({}, 504),
    () => response({ elements: [], remark: 'runtime error: Query timed out' }),
    () => response({ elements: [], remark: 'runtime error: out of memory' }),
    () => Object.assign(response({}), { json: async () => {
      throw new DOMException('aborted', 'AbortError');
    } }),
  ]) {
    const calls: string[] = [];
    const service = new GeolocationService({
      getConfig: () => ({ ...config, overpassFallbackUrl: 'https://fallback.example.test/api/interpreter' }),
      sleep: async () => {},
      fetcher: async (input) => {
        const url = String(input);
        if (url.includes('nominatim')) return response([nominatimItem()]);
        const endpoint = url.split('?')[0];
        calls.push(endpoint);
        if (endpoint === config.overpassUrl) return failure();
        return response({ elements: [{ type: 'node', id: 42, lat: -23.55, lon: -46.63,
          tags: { amenity: 'police', name: 'Delegacia Fictícia' } }] });
      },
    });
    await service.geocode({ city: 'Campinas', state: 'SP' });
    const { confirmedLocation } = await service.geocode({ city: 'Campinas', state: 'SP', candidateId: '123' });
    assert.ok(confirmedLocation);
    const input = { locationId: confirmedLocation.id, radiusKm: 10 };
    assert.equal((await service.nearbyPlaces(input)).places[0].category, 'police');
    await service.nearbyPlaces(input);
    assert.deepEqual(calls, [config.overpassUrl, 'https://fallback.example.test/api/interpreter']);
  }
});

test('timeout no corpo e remark HTTP 200 são falhas e não ficam em cache', async () => {
  let calls = 0;
  const service = new GeolocationService({
    getConfig: () => config,
    sleep: async () => {},
    fetcher: async (input) => {
      if (String(input).includes('nominatim')) return response([nominatimItem()]);
      calls++;
      if (calls === 1) return response({ elements: [], remark: 'runtime error: Query timed out' });
      return response({ elements: [] });
    },
  });
  await service.geocode({ city: 'Campinas', state: 'SP' });
  const { confirmedLocation } = await service.geocode({ city: 'Campinas', state: 'SP', candidateId: '123' });
  assert.ok(confirmedLocation);
  const input = { locationId: confirmedLocation.id, radiusKm: 10 };
  await assert.rejects(service.nearbyPlaces(input), GeolocationProviderTimeoutError);
  assert.deepEqual((await service.nearbyPlaces(input)).places, []);
  assert.equal(calls, 2);
});

test('reutiliza cache de estabelecimentos para confirmações da mesma coordenada municipal', async () => {
  let overpassCalls = 0;
  const service = new GeolocationService({
    getConfig: () => config,
    fetcher: async (input) => {
      if (String(input).includes('nominatim')) return response([nominatimItem()]);
      overpassCalls += 1;
      return response({ elements: [] });
    },
  });
  const { candidates } = await service.geocode({ city: 'Campinas', state: 'SP' });
  const first = await service.geocode({
    city: 'Campinas',
    state: 'SP',
    candidateId: candidates[0].candidateId,
  });
  const second = await service.geocode({
    city: 'Campinas',
    state: 'SP',
    candidateId: candidates[0].candidateId,
  });
  assert.ok(first.confirmedLocation);
  assert.ok(second.confirmedLocation);

  await service.nearbyPlaces({ locationId: first.confirmedLocation.id, radiusKm: 10 });
  await service.nearbyPlaces({ locationId: second.confirmedLocation.id, radiusKm: 10 });
  assert.equal(overpassCalls, 1);
});

test('não aceita coordenadas arbitrárias nem localidade confirmada expirada', async () => {
  const service = new GeolocationService({
    getConfig: () => config,
    fetcher: async () => response([nominatimItem()]),
  });
  await assert.rejects(
    service.nearbyPlaces({
      locationId: '00000000-0000-4000-8000-000000000101',
      radiusKm: 1,
    }),
    GeolocationLocationExpiredError,
  );
});

test('distingue timeout e indisponibilidade dos provedores', async () => {
  const timeoutService = new GeolocationService({
    getConfig: () => config,
    fetcher: async () => {
      throw Object.assign(new Error('timeout'), { name: 'TimeoutError' });
    },
  });
  await assert.rejects(
    timeoutService.geocode({ city: 'Campinas', state: 'SP' }),
    GeolocationProviderTimeoutError,
  );

  const unavailableService = new GeolocationService({
    getConfig: () => config,
    fetcher: async () => {
      throw new Error('network error');
    },
  });
  await assert.rejects(
    unavailableService.geocode({ city: 'Campinas', state: 'SP' }),
    GeolocationProviderUnavailableError,
  );

  for (const [failure, expectedError] of [
    [Object.assign(new Error('timeout'), { name: 'TimeoutError' }), GeolocationProviderTimeoutError],
    [new Error('network error'), GeolocationProviderUnavailableError],
  ] as const) {
    let isGeocode = true;
    const nearbyService = new GeolocationService({
      getConfig: () => config,
      fetcher: async () => {
        if (isGeocode) {
          isGeocode = false;
          return response([nominatimItem()]);
        }
        throw failure;
      },
    });
    const { candidates } = await nearbyService.geocode({ city: 'Campinas', state: 'SP' });
    const confirmed = await nearbyService.geocode({
      city: 'Campinas',
      state: 'SP',
      candidateId: candidates[0].candidateId,
    });
    assert.ok(confirmed.confirmedLocation);
    await assert.rejects(
      nearbyService.nearbyPlaces({
        locationId: confirmed.confirmedLocation.id,
        radiusKm: 10,
      }),
      expectedError,
    );
  }
});

test('serializa solicitações Nominatim com intervalo mínimo de um segundo', async () => {
  let now = 5_000;
  const startedAt: number[] = [];
  const gate = new NominatimRequestGate(
    1_000,
    10,
    () => now,
    async (milliseconds) => {
      now += milliseconds;
    },
  );

  await Promise.all([
    gate.run(async () => startedAt.push(now)),
    gate.run(async () => startedAt.push(now)),
    gate.run(async () => startedAt.push(now)),
  ]);
  assert.deepEqual(startedAt, [5_000, 6_000, 7_000]);
});

test('calcula distância em linha reta usando Haversine', () => {
  assert.equal(
    calculateHaversineDistanceKm(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 1 },
    ),
    111.2,
  );
  assert.equal(
    calculateHaversineDistanceKm(
      { latitude: -23.55, longitude: -46.63 },
      { latitude: -23.55, longitude: -46.63 },
    ),
    0,
  );
});

test('consolida opções municipais praticamente coincidentes e diferencia pontos distintos', async () => {
  const service = new GeolocationService({
    getConfig: () => config,
    fetcher: async () => response([
      { ...nominatimItem(), place_id: 123, lat: '-23.55000' },
      { ...nominatimItem(), place_id: 456, lat: '-23.55004' },
      { ...nominatimItem(), place_id: 789, osm_type: 'way', osm_id: 10, lat: '-23.60000' },
      { ...nominatimItem(), place_id: 790, osm_type: 'relation', osm_id: 11, lat: '-23.60000' },
    ]),
  });
  const { candidates } = await service.geocode({ city: 'Campinas', state: 'SP' });
  assert.deepEqual(candidates.map(candidate => candidate.candidateId), ['123', '789', '790']);
  assert.equal(new Set(candidates.map(candidate => candidate.label)).size, 3);
  assert.match(candidates[1].label, /Referência OSM via 10/);
  assert.match(candidates[2].label, /Referência OSM relação 11/);
});
