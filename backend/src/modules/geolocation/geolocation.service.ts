import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { GeocodeRequest, NearbyPlacesRequest } from './geolocation.schema';

const NOMINATIM_INTERVAL_MS = 1_000;
const MAX_NOMINATIM_PENDING = 10;
const GEOCODE_CACHE_TTL_MS = 60 * 60 * 1_000;
const CONFIRMED_LOCATION_TTL_MS = 15 * 60 * 1_000;
const NEARBY_CACHE_TTL_MS = 5 * 60 * 1_000;
const MAX_CACHE_ENTRIES = 256;
const MAX_NEARBY_RESULTS = 40;
const EARTH_RADIUS_KM = 6_371.0088;

const STATE_NAMES: Record<string, string> = {
  AC: 'Acre',
  AL: 'Alagoas',
  AP: 'Amapá',
  AM: 'Amazonas',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais',
  PA: 'Pará',
  PB: 'Paraíba',
  PR: 'Paraná',
  PE: 'Pernambuco',
  PI: 'Piauí',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul',
  RO: 'Rondônia',
  RR: 'Roraima',
  SC: 'Santa Catarina',
  SP: 'São Paulo',
  SE: 'Sergipe',
  TO: 'Tocantins',
};

export type GeocodeCandidate = {
  candidateId: string;
  city: string;
  state: string;
  label: string;
  latitude: number;
  longitude: number;
};

export type ConfirmedLocation = Omit<GeocodeCandidate, 'candidateId'> & {
  id: string;
};

export type NearbyPlaceCategory = 'hospital' | 'health-unit' | 'police';

export type NearbyPlace = {
  id: string;
  name: string | null;
  category: NearbyPlaceCategory;
  latitude: number;
  longitude: number;
  distanceKm: number;
  address: string | null;
};

export class GeolocationCandidateNotFoundError extends Error {}
export class GeolocationLocationExpiredError extends Error {}
export class GeolocationProviderTimeoutError extends Error {}
export class GeolocationProviderUnavailableError extends Error {}
export class GeolocationInvalidProviderResponseError extends Error {}
export class GeolocationQueueFullError extends Error {}
export class GeolocationConfigurationError extends Error {}

export type GeolocationProviderConfig = {
  nominatimBaseUrl: string;
  overpassUrl: string;
  userAgent: string;
  timeoutMs: number;
  overpassFallbackUrl?: string;
};

type GeolocationServiceDependencies = {
  fetcher?: typeof fetch;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  getConfig?: () => GeolocationProviderConfig;
};

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const OSM_REFERENCE_LABELS = { node: 'nó', way: 'via', relation: 'relação' } as const;

type CachedCandidates = {
  city: string;
  state: string;
  candidates: GeocodeCandidate[];
};

const addressSchema = z.record(z.string(), z.string()).optional();
const nominatimResultSchema = z.object({
  place_id: z.union([z.number(), z.string()]),
  osm_type: z.enum(['node', 'way', 'relation']).optional(),
  osm_id: z.union([z.number(), z.string()]).optional(),
  lat: z.union([z.string(), z.number()]),
  lon: z.union([z.string(), z.number()]),
  address: addressSchema,
});
const overpassElementSchema = z.object({
  type: z.enum(['node', 'way', 'relation']),
  id: z.number().int().positive(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});
const overpassResponseSchema = z.object({
  elements: z.array(overpassElementSchema),
  remark: z.string().optional(),
});

const defaultSleep = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getProviderConfig(): GeolocationProviderConfig {
  const nominatimBaseUrl =
    process.env.NOMINATIM_BASE_URL?.trim() || 'https://nominatim.openstreetmap.org';
  const overpassUrl =
    process.env.OVERPASS_API_URL?.trim() || 'https://overpass-api.de/api/interpreter';
  const overpassFallbackUrl = process.env.OVERPASS_FALLBACK_URL?.trim() || undefined;
  const product = process.env.NOMINATIM_USER_AGENT?.trim() || 'RedeBusca/1.0';
  const contact = process.env.NOMINATIM_CONTACT?.trim();
  const userAgent = contact ? `${product} (contact: ${contact})` : product;
  const rawTimeout = process.env.GEOLOCATION_PROVIDER_TIMEOUT_MS?.trim();
  const timeoutMs = rawTimeout ? Number(rawTimeout) : 25_000;

  try {
    for (const endpoint of [nominatimBaseUrl, overpassUrl, ...(overpassFallbackUrl ? [overpassFallbackUrl] : [])]) {
      const url = new URL(endpoint);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')) {
        throw new Error('URL do provedor inválida');
      }
    }
  } catch {
    throw new GeolocationConfigurationError('Configuração inválida do provedor de geolocalização');
  }

  if (
    !userAgent ||
    /[\r\n]/.test(userAgent) ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1_000 ||
    timeoutMs > 30_000
  ) {
    throw new GeolocationConfigurationError('Configuração inválida do provedor de geolocalização');
  }

  return {
    nominatimBaseUrl: nominatimBaseUrl.replace(/\/+$/, ''),
    overpassUrl,
    overpassFallbackUrl,
    userAgent,
    timeoutMs,
  };
}

function getBrazilianCoordinates(
  latitude: number,
  longitude: number,
): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -35 &&
    latitude <= 6.5 &&
    longitude >= -75 &&
    longitude <= -32
  );
}

function toLocalityCandidate(
  raw: z.infer<typeof nominatimResultSchema>,
  city: string,
  state: string,
): GeocodeCandidate | null {
  const address = raw.address ?? {};
  const resultCity =
    address.city ??
    address.town ??
    address.village ??
    address.municipality ??
    address.county;
  const resultState = address.state;
  const matchesState = address['ISO3166-2-lvl4']
    ? address['ISO3166-2-lvl4'] === `BR-${state}`
    : Boolean(resultState && normalizeText(resultState) === normalizeText(STATE_NAMES[state]));
  const countryCode = address.country_code?.toLowerCase();
  const latitude = Number(raw.lat);
  const longitude = Number(raw.lon);

  if (
    !resultCity ||
    !matchesState ||
    countryCode !== 'br' ||
    normalizeText(resultCity) !== normalizeText(city) ||
    !getBrazilianCoordinates(latitude, longitude)
  ) {
    return null;
  }

  const candidateId = String(raw.place_id);
  if (!/^\d{1,20}$/.test(candidateId)) return null;

  return {
    candidateId,
    city: resultCity,
    state: STATE_NAMES[state],
    label: `${resultCity}, ${STATE_NAMES[state]}, Brasil`,
    latitude,
    longitude,
  };
}

function classifyPlace(tags: Record<string, string>): NearbyPlaceCategory | null {
  if (tags.amenity === 'police') return 'police';
  if (tags.amenity === 'hospital' || tags.healthcare === 'hospital') return 'hospital';
  if (tags.amenity === 'clinic' || tags.healthcare === 'clinic' || tags.healthcare === 'health_centre') return 'health-unit';
  return null;
}

function formatPublicAddress(tags: Record<string, string>): string | null {
  const street = tags['addr:street'];
  const houseNumber = tags['addr:housenumber'];
  const streetLine = [street, houseNumber].filter(Boolean).join(' ');
  const locality = [tags['addr:suburb'], tags['addr:city']].filter(Boolean).join(', ');
  const postalCode = tags['addr:postcode'];
  const parts = [streetLine, locality, postalCode].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function calculateHaversineDistanceKm(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(destination.latitude - origin.latitude);
  const longitudeDelta = toRadians(destination.longitude - origin.longitude);
  const originLatitude = toRadians(origin.latitude);
  const destinationLatitude = toRadians(destination.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(originLatitude) *
      Math.cos(destinationLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;
  const centralAngle = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  return Math.round(EARTH_RADIUS_KM * centralAngle * 100) / 100;
}

export function buildOverpassQuery(
  latitude: number,
  longitude: number,
  radiusMeters: number,
  timeoutSeconds = 10,
): string {
  return [
    `[out:json][timeout:${timeoutSeconds}];`,
    '(',
    `nwr(around:${radiusMeters},${latitude},${longitude})[amenity~"^(hospital|police|clinic)$"];`,
    `nwr(around:${radiusMeters},${latitude},${longitude})[healthcare~"^(hospital|clinic|health_centre)$"];`,
    ');',
    'out body center;',
  ].join('');
}

export class ProviderRequestGate {
  private queue: Promise<void> = Promise.resolve();
  private lastRequestAt: number | null = null;
  private pendingCount = 0;

  constructor(
    private readonly intervalMs = NOMINATIM_INTERVAL_MS,
    private readonly maxPending = MAX_NOMINATIM_PENDING,
    private readonly now: () => number = Date.now,
    private readonly sleep: (milliseconds: number) => Promise<void> = defaultSleep,
  ) {}

  async run<T>(request: () => Promise<T>): Promise<T> {
    if (this.pendingCount >= this.maxPending) {
      throw new GeolocationQueueFullError('Fila de geolocalização temporariamente ocupada');
    }
    this.pendingCount += 1;

    const operation = this.queue.then(async () => {
      if (this.lastRequestAt !== null) {
        const remaining = this.intervalMs - (this.now() - this.lastRequestAt);
        if (remaining > 0) await this.sleep(remaining);
      }
      this.lastRequestAt = this.now();
      return request();
    });
    this.queue = operation.then(
      () => undefined,
      () => undefined,
    );

    try {
      return await operation;
    } finally {
      this.pendingCount -= 1;
    }
  }
}

export { ProviderRequestGate as NominatimRequestGate };

export class GeolocationService {
  private readonly fetcher: typeof fetch;
  private readonly now: () => number;
  private readonly getConfig: () => GeolocationProviderConfig;
  private readonly geocodeCache = new Map<string, CacheEntry<CachedCandidates>>();
  private readonly geocodeInFlight = new Map<string, Promise<GeocodeCandidate[]>>();
  private readonly confirmedLocations = new Map<string, CacheEntry<ConfirmedLocation>>();
  private readonly nearbyCache = new Map<string, CacheEntry<NearbyPlace[]>>();
  private readonly nearbyInFlight = new Map<string, Promise<NearbyPlace[]>>();
  private readonly nominatimGate: ProviderRequestGate;
  private readonly overpassGate: ProviderRequestGate;

  constructor(dependencies: GeolocationServiceDependencies = {}) {
    this.fetcher = dependencies.fetcher ?? globalThis.fetch.bind(globalThis);
    this.now = dependencies.now ?? Date.now;
    this.getConfig = dependencies.getConfig ?? getProviderConfig;
    this.nominatimGate = new ProviderRequestGate(
      NOMINATIM_INTERVAL_MS,
      MAX_NOMINATIM_PENDING,
      this.now,
      dependencies.sleep ?? defaultSleep,
    );
    this.overpassGate = new ProviderRequestGate(
      NOMINATIM_INTERVAL_MS,
      MAX_NOMINATIM_PENDING,
      this.now,
      dependencies.sleep ?? defaultSleep,
    );
  }

  async geocode(input: GeocodeRequest): Promise<{
    candidates: GeocodeCandidate[];
    confirmedLocation: ConfirmedLocation | null;
  }> {
    const key = `${input.state}:${normalizeText(input.city)}`;
    if (input.candidateId) {
      const cached = this.getLiveEntry(this.geocodeCache, key);
      const candidate = cached?.value.candidates.find(
        (item) => item.candidateId === input.candidateId,
      );
      if (!candidate) {
        throw new GeolocationCandidateNotFoundError('A opção de localidade expirou ou não existe');
      }

      const location: ConfirmedLocation = {
        id: randomUUID(),
        city: candidate.city,
        state: candidate.state,
        label: candidate.label,
        latitude: candidate.latitude,
        longitude: candidate.longitude,
      };
      this.setCache(
        this.confirmedLocations,
        location.id,
        location,
        this.now() + CONFIRMED_LOCATION_TTL_MS,
      );
      return { candidates: [], confirmedLocation: location };
    }

    const cached = this.getLiveEntry(this.geocodeCache, key);
    if (cached) {
      return { candidates: cached.value.candidates, confirmedLocation: null };
    }

    const existing = this.geocodeInFlight.get(key);
    if (existing) {
      return { candidates: await existing, confirmedLocation: null };
    }

    const request = this.fetchGeocodeCandidates(input.city, input.state);
    this.geocodeInFlight.set(key, request);
    try {
      const candidates = await request;
      this.setCache(this.geocodeCache, key, {
        city: input.city,
        state: input.state,
        candidates,
      }, this.now() + GEOCODE_CACHE_TTL_MS);
      return { candidates, confirmedLocation: null };
    } finally {
      this.geocodeInFlight.delete(key);
    }
  }

  async nearbyPlaces(input: NearbyPlacesRequest): Promise<{
    places: NearbyPlace[];
    radiusKm: number;
  }> {
    const cachedLocation = this.getLiveEntry(this.confirmedLocations, input.locationId);
    if (!cachedLocation) {
      throw new GeolocationLocationExpiredError('Confirme novamente a localidade para continuar');
    }

    const cacheKey =
      `${cachedLocation.value.latitude.toFixed(5)}:${cachedLocation.value.longitude.toFixed(5)}:` +
      `${input.radiusKm}`;
    const cachedPlaces = this.getLiveEntry(this.nearbyCache, cacheKey);
    if (cachedPlaces) {
      return { places: cachedPlaces.value, radiusKm: input.radiusKm };
    }

    const existing = this.nearbyInFlight.get(cacheKey);
    if (existing) {
      return { places: await existing, radiusKm: input.radiusKm };
    }

    const request = this.overpassGate.run(() =>
      this.fetchNearbyPlaces(cachedLocation.value, input.radiusKm),
    );
    this.nearbyInFlight.set(cacheKey, request);
    try {
      const places = await request;
      this.setCache(
        this.nearbyCache,
        cacheKey,
        places,
        this.now() + NEARBY_CACHE_TTL_MS,
      );
      return { places, radiusKm: input.radiusKm };
    } finally {
      this.nearbyInFlight.delete(cacheKey);
    }
  }

  private async fetchGeocodeCandidates(city: string, state: string): Promise<GeocodeCandidate[]> {
    const config = this.getConfig();
    const url = new URL(`${config.nominatimBaseUrl}/search`);
    url.searchParams.set('city', city);
    url.searchParams.set('state', STATE_NAMES[state]);
    url.searchParams.set('country', 'Brasil');
    url.searchParams.set('countrycodes', 'br');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '5');
    url.searchParams.set('accept-language', 'pt-BR');

    const raw = await this.nominatimGate.run(() =>
      // Cria o prazo ao sair da fila, não enquanto aguarda outras consultas.
      this.fetchProviderJson(url.toString(), {
        headers: { 'User-Agent': config.userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(config.timeoutMs),
      }),
    );
    const parsed = z.array(nominatimResultSchema).safeParse(raw);
    if (!parsed.success) {
      throw new GeolocationInvalidProviderResponseError('Resposta inválida do serviço de geocodificação');
    }

    const distinct: { candidate: GeocodeCandidate; reference: string | null; position: string }[] = [];
    for (const item of parsed.data) {
      const candidate = toLocalityCandidate(item, city, state);
      if (!candidate) continue;
      const reference = item.osm_type && item.osm_id ? `${OSM_REFERENCE_LABELS[item.osm_type]} ${item.osm_id}` : null;
      const position = `${candidate.latitude.toFixed(4)}, ${candidate.longitude.toFixed(4)}`;
      if (distinct.some(other => other.candidate.candidateId === candidate.candidateId ||
        (reference && reference === other.reference) ||
        (position === other.position && (!reference || !other.reference)))) continue;
      distinct.push({ candidate, reference, position });
    }
    return distinct.map(({ candidate, position, reference }) => {
      if (distinct.length === 1) return candidate;
      const samePosition = distinct.some(other => other.candidate !== candidate && other.position === position);
      return {
        ...candidate,
        label: `${candidate.label} · ${position}${samePosition ? ` · Referência OSM ${reference}` : ''}`,
      };
    });
  }

  private async fetchNearbyPlaces(
    location: ConfirmedLocation,
    radiusKm: number,
  ): Promise<NearbyPlace[]> {
    const config = this.getConfig();
    const radiusMeters = Math.round(radiusKm * 1_000);
    const query = buildOverpassQuery(location.latitude, location.longitude, radiusMeters,
      Math.max(1, Math.floor(config.timeoutMs / 1_000) - 2));
    const endpoints = [...new Set([config.overpassUrl, config.overpassFallbackUrl].filter(
      (url): url is string => Boolean(url),
    ))];
    let raw: unknown;
    for (const [index, endpoint] of endpoints.entries()) {
      try {
        const url = new URL(endpoint);
        url.searchParams.set('data', query);
        raw = await this.fetchProviderJson(url.toString(), {
          headers: { 'User-Agent': config.userAgent, Accept: 'application/json' },
          signal: AbortSignal.timeout(config.timeoutMs),
        });
        const envelope = overpassResponseSchema.safeParse(raw);
        if (envelope.success && envelope.data.remark) {
          if (/timed out/i.test(envelope.data.remark)) {
            throw new GeolocationProviderTimeoutError('Tempo limite do serviço externo excedido');
          }
          throw new GeolocationProviderUnavailableError('Serviço externo indisponível');
        }
        break;
      } catch (error) {
        if (index === endpoints.length - 1 || !(
          error instanceof GeolocationProviderTimeoutError ||
          error instanceof GeolocationProviderUnavailableError
        )) throw error;
      }
    }
    const parsed = overpassResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new GeolocationInvalidProviderResponseError('Resposta inválida do serviço de estabelecimentos');
    }

    const uniquePlaces = new Map<string, NearbyPlace>();
    for (const element of parsed.data.elements) {
      const category = classifyPlace(element.tags);
      if (!category) continue;

      const latitude = element.lat ?? element.center?.lat;
      const longitude = element.lon ?? element.center?.lon;
      if (
        latitude === undefined ||
        longitude === undefined ||
        !getBrazilianCoordinates(latitude, longitude)
      ) {
        continue;
      }

      const distanceKm = calculateHaversineDistanceKm(location, { latitude, longitude });
      if (distanceKm > radiusKm) continue;

      const place: NearbyPlace = {
        id: `${element.type}/${element.id}`,
        name: element.tags.name?.trim() || null,
        category,
        latitude,
        longitude,
        distanceKm,
        address: formatPublicAddress(element.tags),
      };
      uniquePlaces.set(place.id, place);
    }

    return Array.from(uniquePlaces.values())
      .sort((left, right) => left.distanceKm - right.distanceKm)
      .slice(0, MAX_NEARBY_RESULTS);
  }

  private async fetchProviderJson(url: string, init: RequestInit): Promise<unknown> {
    try {
      const response = await this.fetcher(url, { ...init, redirect: 'error' });
      if (response.status === 504 || response.status === 408) {
        throw new GeolocationProviderTimeoutError('Tempo limite do serviço externo excedido');
      }
      if (!response.ok) {
        throw new GeolocationProviderUnavailableError('Serviço externo indisponível');
      }
      return await this.readJsonResponse(response);
    } catch (error) {
      if (
        error instanceof GeolocationInvalidProviderResponseError ||
        error instanceof GeolocationProviderTimeoutError ||
        error instanceof GeolocationProviderUnavailableError ||
        error instanceof GeolocationQueueFullError
      ) {
        throw error;
      }
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw new GeolocationProviderTimeoutError('Tempo limite do serviço externo excedido');
      }
      throw new GeolocationProviderUnavailableError('Serviço externo indisponível');
    }
  }

  private async readJsonResponse(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) {
        throw new GeolocationProviderTimeoutError('Tempo limite do serviço externo excedido');
      }
      throw new GeolocationInvalidProviderResponseError('Resposta inválida do serviço externo');
    }
  }

  private getLiveEntry<T>(map: Map<string, CacheEntry<T>>, key: string): CacheEntry<T> | undefined {
    const entry = map.get(key);
    if (entry && entry.expiresAt <= this.now()) {
      map.delete(key);
      return undefined;
    }
    return entry;
  }

  private setCache<T>(
    map: Map<string, CacheEntry<T>>,
    key: string,
    value: T,
    expiresAt: number,
  ): void {
    for (const [entryKey, entry] of map) {
      if (entry.expiresAt <= this.now()) map.delete(entryKey);
    }
    map.set(key, { value, expiresAt });
    while (map.size > MAX_CACHE_ENTRIES) {
      const oldestKey = map.keys().next().value;
      if (oldestKey === undefined) break;
      map.delete(oldestKey);
    }
  }
}

export const geolocationService = new GeolocationService();
