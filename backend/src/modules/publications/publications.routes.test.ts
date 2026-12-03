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

const FORBIDDEN_RESPONSE_KEYS = [
  'authorId',
  'author',
  'password',
  'privateDetails',
  'healthConditions',
  'continuousMedication',
  'mobilityDifficulty',
  'memoryOrDisorientation',
  'disappearanceHistory',
  'otherRelevantInformation',
  'lastKnownAddress',
  'informantName',
  'relationship',
  'contactPhone',
  'hasPoliceReport',
  'policeReportNumber',
  'responsibilityConfirmed',
  'legalGuardianConsent',
  'legalGuardianConsentAt',
  'legalGuardianConsentIp',
  'radiusKm',
  'hypotheticalSpeedKmh',
] as const;

function assertNoSensitiveKeys(payload: unknown) {
  const serialized = JSON.stringify(payload);
  for (const key of FORBIDDEN_RESPONSE_KEYS) {
    assert.equal(
      serialized.includes(`"${key}"`),
      false,
      `Campo sensível "${key}" não deve aparecer na resposta HTTP`,
    );
  }
}

test('GET /api/publications, /mine e /:id respeitam paginação, filtros, autorização por proprietário e modo demo', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  const previousDemo = process.env.DEMO_FEED_ENABLED;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  delete process.env.DEMO_FEED_ENABLED;

  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    if (previousDemo === undefined) delete process.env.DEMO_FEED_ENABLED;
    else process.env.DEMO_FEED_ENABLED = previousDemo;
  });

  const ownerAId = '00000000-0000-4000-8000-00000000000a';
  const ownerBId = '00000000-0000-4000-8000-00000000000b';
  const tokenA = createAuthToken(ownerAId);
  const tokenB = createAuthToken(ownerBId);

  const dbRecords = [
    {
      id: '10000000-0000-4000-8000-000000000001',
      authorId: ownerAId,
      personName: 'Registro Fictício Um',
      age: 29,
      height: '1,70 m',
      physicalCharacteristics: 'Cabelos escuros',
      distinguishingMarks: null,
      lastContactDate: new Date('2026-11-29T00:00:00Z'),
      lastContactTime: new Date('1970-01-01T14:20:00Z'),
      state: 'SP',
      city: 'Campinas',
      neighborhood: 'Centro',
      clothing: 'Camisa azul',
      circumstances: 'Circunstância fictícia autorizada',
      likelyTransport: 'WALKING' as const,
      visibility: 'PRIVATE' as const,
      publishPhotos: false,
      status: 'OPEN' as const,
      photos: [{ position: 0 }],
      createdAt: new Date('2026-11-30T10:00:00.000Z'),
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      authorId: ownerAId,
      personName: 'Registro Fictício Dois',
      age: 42,
      height: null,
      physicalCharacteristics: null,
      distinguishingMarks: null,
      lastContactDate: new Date('2026-11-25T00:00:00Z'),
      lastContactTime: new Date('1970-01-01T09:00:00Z'),
      state: 'MG',
      city: 'Belo Horizonte',
      neighborhood: 'Savassi',
      clothing: null,
      circumstances: null,
      likelyTransport: 'VEHICLE' as const,
      visibility: 'PRIVATE' as const,
      publishPhotos: false,
      status: 'OPEN' as const,
      photos: [],
      createdAt: new Date('2026-11-28T10:00:00.000Z'),
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      authorId: ownerBId,
      personName: 'Registro Privado Outro Usuário',
      age: 31,
      height: null,
      physicalCharacteristics: null,
      distinguishingMarks: null,
      lastContactDate: new Date('2026-11-30T00:00:00Z'),
      lastContactTime: new Date('1970-01-01T18:00:00Z'),
      state: 'RJ',
      city: 'Niterói',
      neighborhood: 'Icaraí',
      clothing: null,
      circumstances: null,
      likelyTransport: null,
      visibility: 'PRIVATE' as const,
      publishPhotos: false,
      status: 'OPEN' as const,
      photos: [],
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
    },
  ];

  const delegate = prisma.publication;
  const originalFindMany = delegate.findMany;
  const originalCount = delegate.count;
  const originalFindUnique = delegate.findUnique;
  t.after(() => {
    delegate.findMany = originalFindMany;
    delegate.count = originalCount;
    delegate.findUnique = originalFindUnique;
  });

  const filterRows = (where?: Prisma.PublicationWhereInput) => {
    return dbRecords.filter((row) => {
      if (!where) return true;
      const clauses = Array.isArray(where.AND) ? where.AND : [where];
      return clauses.every((clause) => {
        if (typeof clause.authorId === 'string' && row.authorId !== clause.authorId) return false;
        if (typeof clause.visibility === 'string' && row.visibility !== clause.visibility) return false;
        if (typeof clause.status === 'string' && row.status !== clause.status) return false;
        if (typeof clause.state === 'string' && row.state !== clause.state) return false;
        if (clause.city && typeof clause.city === 'object' && 'contains' in clause.city && clause.city.contains) {
          if (!row.city.toLowerCase().includes(String(clause.city.contains).toLowerCase())) return false;
        }
        if (Array.isArray(clause.OR)) {
          return clause.OR.some((orItem) => {
            if (orItem.personName && typeof orItem.personName === 'object' && 'contains' in orItem.personName) {
              return row.personName.toLowerCase().includes(String(orItem.personName.contains).toLowerCase());
            }
            if (orItem.city && typeof orItem.city === 'object' && 'contains' in orItem.city) {
              return row.city.toLowerCase().includes(String(orItem.city.contains).toLowerCase());
            }
            if (orItem.state && typeof orItem.state === 'object' && 'contains' in orItem.state) {
              return row.state.toLowerCase().includes(String(orItem.state.contains).toLowerCase());
            }
            return false;
          });
        }
        return true;
      });
    });
  };

  Object.assign(delegate, {
    findMany: async (args: Prisma.PublicationFindManyArgs) => {
      assert.ok(args.select, 'select explícito é obrigatório');
      assert.ok(!('authorId' in args.select), 'authorId não deve ser selecionado na listagem');
      assert.ok(!('privateDetails' in args.select), 'privateDetails não deve ser selecionado');

      const filtered = filterRows(args.where);
      const orderDir = Array.isArray(args.orderBy) && args.orderBy[0]?.createdAt === 'asc' ? 1 : -1;
      const sorted = [...filtered].sort(
        (a, b) => (a.createdAt.getTime() - b.createdAt.getTime()) * orderDir,
      );
      const skip = args.skip ?? 0;
      const take = args.take ?? sorted.length;
      return sorted.slice(skip, skip + take).map(({ authorId: _omit, ...rest }) => rest);
    },
    count: async (args: Prisma.PublicationCountArgs) => {
      return filterRows(args?.where).length;
    },
    findUnique: async (args: Prisma.PublicationFindUniqueArgs) => {
      assert.ok(args.select, 'select explícito é obrigatório');
      assert.ok(!('privateDetails' in args.select), 'privateDetails não deve ser selecionado');
      const found = dbRecords.find((item) => item.id === args.where.id && (!args.where.authorId || item.authorId === args.where.authorId) && (!args.where.visibility || item.visibility === args.where.visibility));
      return found ?? null;
    },
  });

  const app = express();
  app.use(express.json());
  app.use('/api/publications', publicationsRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/publications`;

  const get = (path: string, bearer?: string) =>
    fetch(`${baseUrl}${path}`, {
      headers: bearer ? { Authorization: `Bearer ${bearer}` } : undefined,
    });

  // 1. Modo padrão (restrito): anônimo não recebe registros não aprovados
  const anonList = await get('');
  assert.equal(anonList.status, 200);
  const anonBody = await anonList.json();
  assert.equal(anonBody.publications.length, 0);
  assert.equal(anonBody.meta.mode, 'public');

  // 2. Token inválido retorna 401
  assert.equal((await get('', 'token-invalido')).status, 401);
  assert.equal((await get('/mine')).status, 401);
  assert.equal((await get('/mine', 'token-invalido')).status, 401);

  // 3. /mine retorna apenas publicações do usuário autenticado, ordenadas da mais recente para a mais antiga
  const mineA = await get('/mine?page=1&limit=1', tokenA);
  assert.equal(mineA.status, 200);
  const mineABody = await mineA.json();
  assert.equal(mineABody.publications.length, 1);
  assert.equal(mineABody.publications[0].id, '10000000-0000-4000-8000-000000000001');
  assert.equal(mineABody.pagination.total, 2);
  assert.equal(mineABody.pagination.totalPages, 2);
  assert.equal(mineABody.pagination.hasMore, true);
  assertNoSensitiveKeys(mineABody);
  const photoPath = '/api/publications/10000000-0000-4000-8000-000000000001/photos/0';
  assert.equal(mineABody.publications[0].photoUrl, photoPath);
  assert.deepEqual(mineABody.publications[0].photoUrls, [photoPath]);

  const mineAPage2 = await get('/mine?page=2&limit=1', tokenA);
  const mineAPage2Body = await mineAPage2.json();
  assert.equal(mineAPage2Body.publications[0].id, '10000000-0000-4000-8000-000000000002');
  assert.equal(mineAPage2Body.pagination.hasMore, false);

  // Filtro por estado/pesquisa em /mine
  const mineFiltered = await get('/mine?search=Belo&state=mg', tokenA);
  const mineFilteredBody = await mineFiltered.json();
  assert.equal(mineFilteredBody.publications.length, 1);
  assert.equal(mineFilteredBody.publications[0].city, 'Belo Horizonte');

  const mineByName = await get('/mine?search=Fict%C3%ADcio+Dois', tokenA);
  const mineByNameBody = await mineByName.json();
  assert.equal(mineByNameBody.publications.length, 1);
  assert.equal(mineByNameBody.publications[0].id, '10000000-0000-4000-8000-000000000002');

  const mineBySearchState = await get('/mine?search=MG', tokenA);
  const mineBySearchStateBody = await mineBySearchState.json();
  assert.equal(mineBySearchStateBody.publications.length, 1);
  assert.equal(mineBySearchStateBody.publications[0].state, 'MG');

  const mineByCity = await get('/mine?city=campinas', tokenA);
  const mineByCityBody = await mineByCity.json();
  assert.equal(mineByCityBody.publications.length, 1);
  assert.equal(mineByCityBody.publications[0].city, 'Campinas');

  // Usuário B só vê seus próprios registros em /mine
  const mineB = await get('/mine', tokenB);
  const mineBBody = await mineB.json();
  assert.equal(mineBBody.publications.length, 1);
  assert.equal(mineBBody.publications[0].id, '10000000-0000-4000-8000-000000000003');

  // 4. Consulta por ID respeita autorização por proprietário, 401, 404 e 400
  assert.equal((await get('/10000000-0000-4000-8000-000000000001')).status, 401);
  assert.equal((await get('/10000000-0000-4000-8000-000000000001', tokenB)).status, 404);

  assert.equal((await get('/99999999-0000-4000-8000-999999999999')).status, 401);

  const ownerDetail = await get('/10000000-0000-4000-8000-000000000001', tokenA);
  assert.equal(ownerDetail.status, 200);
  const ownerDetailBody = await ownerDetail.json();
  assert.equal(ownerDetailBody.publication.personName, 'Registro Fictício Um');
  assert.equal(ownerDetailBody.publication.likelyTransport, 'walking');
  assert.equal(ownerDetailBody.publication.status, 'OPEN');
  assert.equal(ownerDetailBody.publication.isOwner, true);
  assertNoSensitiveKeys(ownerDetailBody);

  assert.equal((await get('/99999999-0000-4000-8000-999999999999', tokenA)).status, 404);
  assert.equal((await get('/id-invalido', tokenA)).status, 400);
  assert.equal((await get('?page=0', tokenA)).status, 400);
  assert.equal((await get('?state=SAO', tokenA)).status, 400);

  const openStatus = await get('/mine?status=OPEN&limit=1', tokenA);
  assert.equal((await openStatus.json()).pagination.total, 2);
  const filteredStatus = await get('/mine?status=CLOSED', tokenA);
  assert.equal((await filteredStatus.json()).pagination.total, 0);
  assert.equal((await get('?status=invalid', tokenA)).status, 400);

  // 5. Modo demonstração acadêmica explícito: serve apenas registros fictícios autorizados, separados de dados reais
  process.env.DEMO_FEED_ENABLED = 'true';
  const demoFeed = await get('?demo=true&page=1&limit=4&sort=newest');
  assert.equal(demoFeed.status, 200);
  const demoFeedBody = await demoFeed.json();
  assert.equal(demoFeedBody.meta.mode, 'demo');
  assert.equal(demoFeedBody.publications.length, 4);
  assert.equal(demoFeedBody.pagination.total, 10);
  assert.equal(demoFeedBody.pagination.hasMore, true);
  assert.ok(
    demoFeedBody.publications.every((p: { visibility: string }) => p.visibility === 'PUBLIC_DEMO'),
    'Feed demo nunca deve misturar registros reais não aprovados',
  );
  assertNoSensitiveKeys(demoFeedBody);

  const demoClosed = await get('?demo=true&status=CLOSED');
  assert.equal((await demoClosed.json()).pagination.total, 0);

  // Filtro por estado + cidade no modo demo
  const demoSpCampinas = await get('?demo=true&state=SP&city=Campinas');
  const demoSpCampinasBody = await demoSpCampinas.json();
  assert.equal(demoSpCampinasBody.publications.length, 2);
  assert.ok(new Date(demoSpCampinasBody.publications[0].createdAt) > new Date(demoSpCampinasBody.publications[1].createdAt));

  // Detalhe de registro demo funciona para link compartilhável
  const demoDetail = await get('/00000000-0000-4000-8000-000000000101');
  assert.equal(demoDetail.status, 200);
  const demoDetailBody = await demoDetail.json();
  assert.equal(demoDetailBody.publication.visibility, 'PUBLIC_DEMO');
  assertNoSensitiveKeys(demoDetailBody);

  // Mesmo em modo demo, um link para registro privado real continua bloqueado para não proprietário!
  assert.equal((await get('/10000000-0000-4000-8000-000000000001')).status, 401);
  assert.equal((await get('/10000000-0000-4000-8000-000000000001', tokenB)).status, 404);
});
