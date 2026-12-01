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
