import { z } from 'zod';
import { TRANSPORT_MODES } from './search-radius.constants';

const UTC_OFFSET_REGEX = /^(Z|([+-])(\d{2}):(\d{2}))$/;
const MIN_UTC_OFFSET_MINUTES = -12 * 60;
const MAX_UTC_OFFSET_MINUTES = 14 * 60;

export function parseUtcOffsetMinutes(value: string): number | null {
  const match = value.match(UTC_OFFSET_REGEX);
  if (!match) return null;
  if (match[1] === 'Z') return 0;

  const sign = match[2] === '-' ? -1 : 1;
  const hours = Number(match[3]);
  const minutes = Number(match[4]);

  if (minutes >= 60) return null;

  const totalMinutes = sign * (hours * 60 + minutes);
  if (totalMinutes < MIN_UTC_OFFSET_MINUTES || totalMinutes > MAX_UTC_OFFSET_MINUTES) {
    return null;
  }

  return totalMinutes;
}

export function isValidTimezone(value: string): boolean {
  if (!value || /\s/.test(value)) return false;

  if (value === 'Z' || value.startsWith('+') || value.startsWith('-')) {
    return parseUtcOffsetMinutes(value) !== null;
  }

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const calculateSearchRadiusSchema = z.strictObject({
  lastContactDate: z.iso.date('Informe uma data válida no formato AAAA-MM-DD'),
  lastContactTime: z
    .string('Informe o horário aproximado do último contato')
    .trim()
    .regex(
      /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/,
      'Informe um horário válido no formato HH:mm ou HH:mm:ss',
    ),
  likelyTransport: z.enum(TRANSPORT_MODES, 'Meio de deslocamento inválido'),
  timezone: z
    .string('Informe um fuso horário válido')
    .trim()
    .min(1, 'Informe um fuso horário válido')
    .refine(isValidTimezone, 'Fuso horário inválido ou não suportado')
    .optional(),
});

export type CalculateSearchRadiusInput = z.infer<typeof calculateSearchRadiusSchema>;
