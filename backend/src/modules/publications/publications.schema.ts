import { z } from 'zod';

const requiredText = z.string('Informe um texto').trim().min(1, 'Campo obrigatório');
const optionalText = z.string('Informe um texto').trim().transform(value => value || null).nullish();
const preference = z.boolean('Informe verdadeiro ou falso').default(false);
const sensitiveFields = [
  'healthConditions', 'continuousMedication', 'mobilityDifficulty',
  'memoryOrDisorientation', 'disappearanceHistory', 'otherRelevantInformation',
] as const;

const privateDetails = z.strictObject({
  lastKnownAddress: optionalText,
  healthConditions: optionalText,
  healthConditionsPreferNotToSay: preference,
  continuousMedication: optionalText,
  continuousMedicationPreferNotToSay: preference,
  mobilityDifficulty: optionalText,
  mobilityDifficultyPreferNotToSay: preference,
  memoryOrDisorientation: optionalText,
  memoryOrDisorientationPreferNotToSay: preference,
  disappearanceHistory: optionalText,
  disappearanceHistoryPreferNotToSay: preference,
  otherRelevantInformation: optionalText,
  otherRelevantInformationPreferNotToSay: preference,
  informantName: optionalText,
  relationship: optionalText,
  contactPhone: optionalText,
  hasPoliceReport: z.enum(['yes', 'no', 'prefer-not-to-say'], 'Resposta inválida').nullish(),
  policeReportNumber: optionalText,
  responsibilityConfirmed: z.literal(true, 'Confirme a responsabilidade pelas informações'),
  legalGuardianConsent: z.boolean('Consentimento inválido').nullish(),
}).superRefine((details, ctx) => {
  for (const field of sensitiveFields) {
    if (details[field] && details[`${field}PreferNotToSay`]) {
      ctx.addIssue({ code: 'custom', path: [field], message: 'Remova a resposta ao preferir não informar' });
    }
  }
  if (details.policeReportNumber && details.hasPoliceReport !== 'yes') {
    ctx.addIssue({ code: 'custom', path: ['policeReportNumber'], message: 'Confirme a existência do boletim antes de informar o número' });
  }
});

export const createPublicationSchema = z.strictObject({
  personName: requiredText,
  age: z.number('Informe a idade em anos').int('Informe uma idade inteira').min(0).max(120),
  height: optionalText,
  physicalCharacteristics: optionalText,
  distinguishingMarks: optionalText,
  lastContactDate: z.iso.date('Informe uma data válida no formato AAAA-MM-DD'),
  lastContactTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Informe um horário válido no formato HH:mm ou HH:mm:ss'),
  state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Informe a sigla do estado'),
  city: requiredText,
  neighborhood: requiredText,
  clothing: optionalText,
  circumstances: optionalText,
  likelyTransport: z.enum(['walking', 'vehicle', 'public-transport', 'unknown'], 'Transporte inválido').nullish(),
  privateDetails: privateDetails.nullish(),
}).superRefine((publication, ctx) => {
  if (publication.age < 18 && !publication.privateDetails?.legalGuardianConsent) {
    ctx.addIssue({ code: 'custom', path: ['privateDetails', 'legalGuardianConsent'], message: 'Confirme a autorização do responsável legal' });
  }
});

export type CreatePublicationInput = z.infer<typeof createPublicationSchema>;

export function validatePublicationCreation(body: unknown, user: { id: string }) {
  return createPublicationSchema.transform(data => ({ ...data, authorId: user.id })).safeParse(body);
}

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const publicationStatus = z.enum(['OPEN', 'LOCATED', 'CLOSED'], 'Status inválido');
export const publicationStatusUpdateSchema = z.strictObject({ status: publicationStatus });
export const publicationPhotoParamsSchema = z.strictObject({
  id: z.uuid('Identificador de publicação inválido'),
  position: z.enum(['0', '1', '2'], 'Posição da fotografia inválida').transform(Number),
});

export const publicationListQuerySchema = z.strictObject({
  page: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number('Informe um número de página válido')
      .int('Informe um número inteiro de página')
      .min(1, 'A página mínima é 1')
      .default(1),
  ),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number('Informe um limite válido')
      .int('Informe um limite inteiro')
      .min(1, 'O limite mínimo é 1')
      .max(50, 'O limite máximo é 50')
      .default(9),
  ),
  search: z.preprocess(
    emptyToUndefined,
    z.string('Informe um termo de busca válido').trim().max(120, 'A busca deve ter no máximo 120 caracteres').optional(),
  ),
  state: z.preprocess(
    emptyToUndefined,
    z
      .string('Informe a sigla do estado')
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Informe a sigla do estado com 2 letras')
      .optional(),
  ),
  city: z.preprocess(
    emptyToUndefined,
    z.string('Informe uma cidade válida').trim().max(100, 'A cidade deve ter no máximo 100 caracteres').optional(),
  ),
  demo: z.enum(['true']).optional(),
  status: z.preprocess(emptyToUndefined, publicationStatus.optional()),
  sort: z.preprocess(
    emptyToUndefined,
    z.enum(['newest', 'oldest'], 'Ordenação inválida').default('newest'),
  ),
});

export type PublicationListQuery = z.infer<typeof publicationListQuerySchema>;

export const publicationIdParamsSchema = z.strictObject({
  id: z.string('Identificador inválido').trim().uuid('Identificador de publicação inválido'),
});

export const publicationVisibilitySchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('request'), consent: z.literal(true), publishPhotos: z.boolean() }),
  z.strictObject({ action: z.literal('revoke') }),
]);
export const publicationReviewSchema = z.discriminatedUnion('decision', [
  z.strictObject({ requestId: z.uuid(), decision: z.literal('approve'), authorizationVerified: z.literal(true) }),
  z.strictObject({ requestId: z.uuid(), decision: z.literal('reject') }),
]);
