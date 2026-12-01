import {
  ACADEMIC_LIMITATION_WARNINGS,
  DEFAULT_TIMEZONE,
  HYPOTHETICAL_SPEEDS_KMH,
  MAX_ELAPSED_HOURS,
  MAX_ELAPSED_MS,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MS_PER_SECOND,
  TRANSPORT_LABELS,
  type TransportMode,
} from './search-radius.constants';
import {
  parseUtcOffsetMinutes,
  type CalculateSearchRadiusInput,
} from './search-radius.schema';

export type SearchRadiusClock = () => Date;

export type SearchRadiusStatus = 'available' | 'insufficient-data' | 'window-exceeded';

export type ElapsedTimeBreakdown = {
  totalMilliseconds: number;
  totalSeconds: number;
  totalMinutes: number;
  totalHours: number;
  hours: number;
  minutes: number;
  seconds: number;
};

export type SearchRadiusEstimate = {
  available: boolean;
  status: SearchRadiusStatus;
  unavailableReason: string | null;
  likelyTransport: TransportMode;
  transportLabel: string;
  hypotheticalSpeedKmh: number | null;
  radiusKm: number | null;
  elapsedTime: ElapsedTimeBreakdown;
  lastContactAt: string;
  timezone: string;
  referenceTime: string;
  maxElapsedHours: number;
  isAcademicSimulation: true;
  warnings: string[];
};

export class FutureLastContactError extends Error {
  public readonly field: 'lastContactDate' | 'lastContactTime';

  constructor(field: 'lastContactDate' | 'lastContactTime', message: string) {
    super(message);
    this.name = 'FutureLastContactError';
    this.field = field;
  }
}

function getIanaTimeZoneOffsetMs(utcTimestampMs: number, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(new Date(utcTimestampMs));
  const values: Record<string, number> = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }

  const hour = values.hour === 24 ? 0 : values.hour;
  const tzAsUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    hour,
    values.minute,
    values.second,
  );

  return tzAsUtc - utcTimestampMs;
}

export function resolveLastContactInstant(
  lastContactDate: string,
  lastContactTime: string,
  timezone: string,
): Date {
  const [year, month, day] = lastContactDate.split('-').map(Number);
  const timeParts = lastContactTime.split(':').map(Number);
  const hour = timeParts[0];
  const minute = timeParts[1];
  const second = timeParts[2] ?? 0;

  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const offsetMinutes = parseUtcOffsetMinutes(timezone);

  if (offsetMinutes !== null) {
    return new Date(wallClockAsUtc - offsetMinutes * MS_PER_MINUTE);
  }

  const initialOffsetMs = getIanaTimeZoneOffsetMs(wallClockAsUtc, timezone);
  let candidateUtcMs = wallClockAsUtc - initialOffsetMs;
  const refinedOffsetMs = getIanaTimeZoneOffsetMs(candidateUtcMs, timezone);

  if (refinedOffsetMs !== initialOffsetMs) {
    candidateUtcMs = wallClockAsUtc - refinedOffsetMs;
  }

  return new Date(candidateUtcMs);
}

function formatDateInTimezone(date: Date, timezone: string): string {
  const offsetMinutes = parseUtcOffsetMinutes(timezone);

  if (offsetMinutes !== null) {
    const shifted = new Date(date.getTime() + offsetMinutes * MS_PER_MINUTE);
    const year = shifted.getUTCFullYear();
    const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shifted.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  return `${values.year}-${values.month}-${values.day}`;
}

function buildElapsedTime(elapsedMs: number): ElapsedTimeBreakdown {
  const totalSecondsExact = elapsedMs / MS_PER_SECOND;
  const totalWholeSeconds = Math.floor(totalSecondsExact);

  return {
    totalMilliseconds: elapsedMs,
    totalSeconds: totalSecondsExact,
    totalMinutes: elapsedMs / MS_PER_MINUTE,
    totalHours: elapsedMs / MS_PER_HOUR,
    hours: Math.floor(totalWholeSeconds / 3600),
    minutes: Math.floor((totalWholeSeconds % 3600) / 60),
    seconds: totalWholeSeconds % 60,
  };
}

export function calculateSearchRadius(
  input: CalculateSearchRadiusInput,
  now: SearchRadiusClock = () => new Date(),
): SearchRadiusEstimate {
  const referenceTime = now();
  const resolvedTimezone = input.timezone ?? DEFAULT_TIMEZONE;
  const lastContactAt = resolveLastContactInstant(
    input.lastContactDate,
    input.lastContactTime,
    resolvedTimezone,
  );

  const elapsedMs = referenceTime.getTime() - lastContactAt.getTime();
  if (elapsedMs < 0) {
    const referenceDateInTimezone = formatDateInTimezone(referenceTime, resolvedTimezone);
    if (input.lastContactDate > referenceDateInTimezone) {
      throw new FutureLastContactError(
        'lastContactDate',
        'A data do último contato não pode estar no futuro',
      );
    }

    throw new FutureLastContactError(
      'lastContactTime',
      'O horário do último contato não pode estar no futuro',
    );
  }

  const elapsedTime = buildElapsedTime(elapsedMs);
  const transportLabel = TRANSPORT_LABELS[input.likelyTransport];
  const baseResponse = {
    likelyTransport: input.likelyTransport,
    transportLabel,
    elapsedTime,
    lastContactAt: lastContactAt.toISOString(),
    timezone: resolvedTimezone,
    referenceTime: referenceTime.toISOString(),
    maxElapsedHours: MAX_ELAPSED_HOURS,
    isAcademicSimulation: true as const,
    warnings: [...ACADEMIC_LIMITATION_WARNINGS],
  };

  if (input.likelyTransport === 'unknown') {
    return {
      ...baseResponse,
      available: false,
      status: 'insufficient-data',
      unavailableReason:
        'Não há dados suficientes para estimar o raio demonstrativo porque o meio de deslocamento foi informado como desconhecido.',
      hypotheticalSpeedKmh: null,
      radiusKm: null,
    };
  }

  const hypotheticalSpeedKmh = HYPOTHETICAL_SPEEDS_KMH[input.likelyTransport];

  if (elapsedMs > MAX_ELAPSED_MS) {
    return {
      ...baseResponse,
      available: false,
      status: 'window-exceeded',
      unavailableReason: `Estimativa indisponível: o tempo decorrido ultrapassou o limite demonstrativo de ${MAX_ELAPSED_HOURS} horas.`,
      hypotheticalSpeedKmh,
      radiusKm: null,
    };
  }

  // Arredondamento ocorre apenas na camada de apresentação; preservamos precisão na fórmula.
  const radiusKm = (hypotheticalSpeedKmh * elapsedMs) / MS_PER_HOUR;

  return {
    ...baseResponse,
    available: true,
    status: 'available',
    unavailableReason: null,
    hypotheticalSpeedKmh,
    radiusKm,
  };
}
