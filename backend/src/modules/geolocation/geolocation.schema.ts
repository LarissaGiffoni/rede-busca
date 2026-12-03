import { z } from 'zod';

export const BRAZILIAN_STATE_CODES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS',
  'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC',
  'SP', 'SE', 'TO',
] as const;

const cityNameSchema = z
  .string('Informe uma cidade')
  .trim()
  .min(2, 'Informe uma cidade válida')
  .max(100, 'A cidade deve ter no máximo 100 caracteres')
  .regex(/^[\p{L}][\p{L}\p{M} .'-]*$/u, 'Informe somente o nome de uma cidade');

export const geocodeRequestSchema = z.strictObject({
  city: cityNameSchema,
  state: z.enum(BRAZILIAN_STATE_CODES, 'Informe uma sigla de estado válida'),
  candidateId: z
    .string()
    .trim()
    .regex(/^\d{1,20}$/, 'Identificador de localidade inválido')
    .optional(),
});

export const nearbyPlacesRequestSchema = z.strictObject({
  locationId: z.string().uuid('Confirme uma localidade antes de consultar serviços'),
  radiusKm: z.number().min(0.1, 'O raio mínimo é 0,1 km').max(10, 'O raio máximo é 10 km').default(10),
});

export type GeocodeRequest = z.infer<typeof geocodeRequestSchema>;
export type NearbyPlacesRequest = z.infer<typeof nearbyPlacesRequestSchema>;
