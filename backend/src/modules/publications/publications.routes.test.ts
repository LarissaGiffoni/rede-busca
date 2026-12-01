import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { createAuthToken } from '../auth/auth.jwt';
import publicationsRoutes from './publications.routes';

test('POST /api/publications autentica, valida e grava apenas entradas válidas', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/publications', publicationsRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/publications`;
  const token = createAuthToken('autor-ficticio');
  const body = {
    personName: 'Pessoa fictícia', age: 22, lastContactDate: '2024-02-29',
    lastContactTime: '00:03', state: 'SP', city: 'Cidade fictícia', neighborhood: 'Centro',
    likelyTransport: 'public-transport',
  };
  const post = (data: unknown, bearer?: string) => fetch(url, {
    method: 'POST', headers: {
      'Content-Type': 'application/json', ...(bearer && { Authorization: `Bearer ${bearer}` }),
    }, body: JSON.stringify(data),
  });
  const writes: Prisma.PublicationCreateArgs[] = [];
  let missingAuthor = false;
  const delegate = prisma.publication;
  const originalCreate = delegate.create;
  t.after(() => { delegate.create = originalCreate; });
  Object.assign(delegate, { create: async (args: Prisma.PublicationCreateArgs) => {
    writes.push(args);
    if (missingAuthor) throw new Prisma.PrismaClientKnownRequestError('Autor ausente', {
      code: 'P2025', clientVersion: Prisma.prismaVersion.client,
    });
    return { id: 'publicacao-ficticia' };
  } });

  assert.equal((await post(body)).status, 401);
  assert.equal((await post(body, 'invalido')).status, 401);
  assert.equal((await post({ ...body, authorId: 'outro' }, token)).status, 400);
  const invalid = await post({ ...body, city: '' }, token);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).details[0].field, 'city');
  assert.equal(writes.length, 0);

  const response = await post({ ...body, privateDetails: {
    responsibilityConfirmed: true, informantName: 'Informante fictício', hasPoliceReport: 'yes',
  } }, token);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { publication: { id: 'publicacao-ficticia' } });
  assert.equal(writes.length, 1);
  const { data, select } = writes[0];
  assert.deepEqual(data.author, { connect: { id: 'autor-ficticio' } });
  assert.deepEqual(data.lastContactDate, new Date('2024-02-29T00:00:00Z'));
  assert.deepEqual(data.lastContactTime, new Date('1970-01-01T00:03:00Z'));
  assert.equal(data.likelyTransport, 'PUBLIC_TRANSPORT');
  assert.equal(data.privateDetails?.create?.hasPoliceReport, 'YES');
  assert.equal(data.privateDetails?.create?.informantName, 'Informante fictício');
  assert.ok(select?.id);
  for (const key of ['author', 'authorId', 'privateDetails', '_count']) {
    assert.ok(!(key in select));
  }
  assert.equal((await post(body, token)).status, 201);
  assert.equal(writes[1].data.privateDetails, undefined);

  missingAuthor = true;
  assert.equal((await post(body, token)).status, 401);
});
