import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePublicationCreation } from './publications.schema';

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
