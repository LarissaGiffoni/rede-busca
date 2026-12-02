import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  publicationIdParamsSchema,
  publicationListQuerySchema,
  validatePublicationCreation,
} from './publications.schema';

const body = {
  personName: 'Pessoa fictícia', age: 20, lastContactDate: '2024-02-29',
  lastContactTime: '23:59', state: 'SP', city: 'Cidade fictícia', neighborhood: 'Centro',
};
const validate = (fields: Record<string, unknown>) =>
  validatePublicationCreation({ ...body, ...fields }, { id: 'autor-ficticio' });

test('atribui autoria da sessão e rejeita autoria no corpo', () => {
  assert.equal(validate({}).data?.authorId, 'autor-ficticio');
  assert.equal(validate({ authorId: 'outro' }).success, false);
});

test('valida campos obrigatórios, calendário, horário, idade e transporte', () => {
  for (const fields of [{ city: ' ' }, { age: '20' }, { lastContactDate: '2023-02-29' },
    { lastContactTime: '24:00' }, { likelyTransport: 'avião' }]) {
    assert.equal(validate(fields).success, false);
  }
});

test('valida privacidade e consentimento para menores', () => {
  const details = { responsibilityConfirmed: true, healthConditionsPreferNotToSay: true };
  assert.equal(validate({ age: 17 }).success, false);
  assert.equal(validate({ age: 17, privateDetails: { ...details, legalGuardianConsent: true } }).success, true);
  assert.equal(validate({ privateDetails: { ...details, healthConditions: 'Resposta fictícia' } }).success, false);
  assert.equal(validate({ privateDetails: { ...details, hasPoliceReport: 'inválido' } }).success, false);
});

test('valida parâmetros de consulta da listagem de publicações', () => {
  const defaults = publicationListQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  assert.deepEqual(defaults.data, { page: 1, limit: 9, sort: 'newest' });

  const normalized = publicationListQuerySchema.safeParse({
    page: '2',
    limit: '15',
    search: '  Campinas  ',
    state: 'sp',
    city: '  Campinas ',
    sort: 'oldest',
  });
  assert.equal(normalized.success, true);
  assert.deepEqual(normalized.data, {
    page: 2,
    limit: 15,
    search: 'Campinas',
    state: 'SP',
    city: 'Campinas',
    sort: 'oldest',
  });

  for (const invalidQuery of [
    { page: '0' },
    { limit: '51' },
    { state: 'SAO' },
    { sort: 'random' },
    { authorId: 'invasor' },
  ]) {
    assert.equal(publicationListQuerySchema.safeParse(invalidQuery).success, false);
  }
});

test('valida UUID nos parâmetros de rota de publicação', () => {
  assert.equal(
    publicationIdParamsSchema.safeParse({ id: '00000000-0000-4000-8000-000000000101' }).success,
    true,
  );
  assert.equal(publicationIdParamsSchema.safeParse({ id: 'nao-e-uuid' }).success, false);
});
