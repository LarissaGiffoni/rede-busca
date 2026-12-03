import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { type Prisma, type PublicationStatus } from '@prisma/client';
import express from 'express';
import sharp from 'sharp';
import { prisma } from '../../config/prisma';
import { createAuthToken } from '../auth/auth.jwt';
import publicationsRoutes from './publications.routes';

const id = '10000000-0000-4000-8000-000000000001';
const owner = 'autor-ficticio';
const publication = {
  personName: 'Pessoa fictícia', age: 21, lastContactDate: '2026-10-03',
  lastContactTime: '09:30', state: 'SP', city: 'Cidade fictícia',
  neighborhood: 'Bairro fictício', privateDetails: { responsibilityConfirmed: true },
};

function mockDelegate<T extends object, K extends keyof T, Args, Result>(
  t: TestContext, delegate: T, key: K, implementation: (args: Args) => Promise<Result>,
) {
  const original = delegate[key];
  const mocked = t.mock.fn(implementation);
  Object.assign(delegate, { [key]: mocked });
  t.after(() => { delegate[key] = original; });
  return mocked;
}

async function serverFor(t: TestContext) {
  const jwtSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (jwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = jwtSecret;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/publications', publicationsRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/publications`;
  const ownerToken = createAuthToken(owner);
  return { baseUrl, ownerToken, otherToken: createAuthToken('outra-conta') };
}

test('cria publicação e fotografias sanitizadas em uma única escrita após validação', async (t) => {
  const { baseUrl, ownerToken } = await serverFor(t);
  const writes: Prisma.PublicationCreateArgs[] = [];
  mockDelegate(t, prisma.publication, 'create', async (args: Prisma.PublicationCreateArgs) => {
    writes.push(args);
    return { id, status: 'OPEN' };
  });

  const photo = sharp({ create: { width: 8, height: 6, channels: 3, background: '#c9a45c' } });
  const jpeg = await photo.clone().withExif({ IFD0: { Artist: 'Identificador fictício' } }).jpeg().toBuffer();
  const png = await photo.clone().png().toBuffer();
  const webp = await photo.clone().webp().toBuffer();
  assert.ok((await sharp(jpeg).metadata()).exif);
  const attachments = [
    new File([Uint8Array.from(jpeg)], 'principal.jpg', { type: 'image/jpeg' }),
    new File([Uint8Array.from(png)], 'outra.png', { type: 'image/png' }),
    new File([Uint8Array.from(webp)], 'terceira.webp', { type: 'image/webp' }),
  ];

  const submit = (files: File[], data: unknown = publication, token: string | null = ownerToken) => {
    const body = new FormData();
    body.set('publication', JSON.stringify(data));
    files.forEach(file => body.append('photos', file));
    return fetch(baseUrl, { method: 'POST', body, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  };
  assert.equal((await submit(attachments, publication, null)).status, 401);
  assert.equal((await submit(attachments, publication, 'inválido')).status, 401);
  assert.equal((await submit(attachments, { ...publication, age: 17 })).status, 400);
  assert.equal((await submit(attachments, { ...publication, privateDetails: undefined })).status, 400);
  assert.equal((await submit(attachments, { ...publication, status: 'CLOSED' })).status, 400);
  assert.equal((await submit([...attachments, attachments[0]])).status, 400);
  const oversized = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'grande.jpg', { type: 'image/jpeg' });
  assert.equal((await submit([oversized])).status, 413);

  for (const invalid of [
    new File(['<svg/>'], 'disfarce.jpg', { type: 'image/jpeg' }),
    new File([Uint8Array.from(png)], 'formato.jpg', { type: 'image/jpeg' }),
    new File([Uint8Array.from(png)], 'extensao.svg', { type: 'image/png' }),
    new File([Uint8Array.from(jpeg.subarray(0, 40))], 'corrompida.jpg', { type: 'image/jpeg' }),
  ]) {
    assert.equal((await submit([attachments[0], invalid])).status, 400);
  }
  assert.equal(writes.length, 0);

  const valid = await submit(attachments, {
    ...publication,
    age: 17,
    privateDetails: { responsibilityConfirmed: true, legalGuardianConsent: true },
  });
  assert.equal(valid.status, 201);
  assert.deepEqual(await valid.json(), { publication: { id, status: 'OPEN' } });
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].data.author, { connect: { id: owner } });
  assert.equal(writes[0].data.privateDetails?.create?.legalGuardianConsent, true);
  const photos = writes[0].data.photos?.create;
  assert.ok(Array.isArray(photos));
  assert.deepEqual(photos.map(photo => photo.position), [0, 1, 2]);
  for (const photo of photos) {
    const metadata = await sharp(Buffer.from(photo.content as Uint8Array)).metadata();
    assert.equal(metadata.format, 'webp');
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.icc, undefined);
    assert.equal(metadata.xmp, undefined);
  }
});

test('restringe a leitura da fotografia ao proprietário e serve bytes privados', async (t) => {
  const { baseUrl, ownerToken, otherToken } = await serverFor(t);
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#111111' } }).webp().toBuffer();
  const read = mockDelegate(t, prisma.publicationPhoto, 'findFirst', async (args: Prisma.PublicationPhotoFindFirstArgs) => {
    assert.deepEqual(args.select, { content: true });
    assert.equal(args.where?.publicationId, id);
    assert.equal(args.where?.position, 0);
    return args.where?.publication && 'OR' in args.where.publication &&
      args.where.publication.OR?.some(rule => rule.authorId === owner) ? { content: bytes } : null;
  });

  const get = (position: string, token?: string) =>
    fetch(`${baseUrl}/${id}/photos/${position}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  assert.equal((await get('0')).status, 404);
  assert.equal((await get('3', ownerToken)).status, 400);
  assert.equal(read.mock.callCount(), 1);
  assert.equal((await get('0', otherToken)).status, 404);
  const response = await get('0', ownerToken);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/webp');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
});

test('valida autoria, regras de transição, repetição e conflito de concorrência', async (t) => {
  const { baseUrl, ownerToken, otherToken } = await serverFor(t);
  let current: PublicationStatus = 'OPEN';
  let concurrentChange = false;
  const find = mockDelegate(t, prisma.publication, 'findUnique', async (args: Prisma.PublicationFindUniqueArgs) =>
    args.where.id === id && args.where.authorId === owner ? { status: current } : null);
  const update = mockDelegate(t, prisma.publication, 'updateMany', async (args: Prisma.PublicationUpdateManyArgs) => {
    assert.deepEqual(args.where, { id, authorId: owner, status: current });
    if (concurrentChange) {
      current = 'CLOSED';
      return { count: 0 };
    }
    current = args.data.status as PublicationStatus;
    return { count: 1 };
  });

  const patch = (data: unknown, token: string | null = ownerToken, target = id) =>
    fetch(`${baseUrl}/${target}/status`, {
      method: 'PATCH', body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    });

  assert.equal((await patch({ status: 'LOCATED' }, null)).status, 401);
  assert.equal((await patch({ status: 'INVALID' })).status, 400);
  assert.equal((await patch({ status: 'LOCATED', authorId: owner })).status, 400);
  assert.equal(find.mock.callCount(), 0);
  assert.equal((await patch({ status: 'LOCATED' }, otherToken)).status, 404);
  assert.equal((await patch({ status: 'LOCATED' }, ownerToken, '10000000-0000-4000-8000-000000000002')).status, 404);
  assert.equal(update.mock.callCount(), 0);

  const located = await patch({ status: 'LOCATED' });
  assert.equal(located.status, 200);
  assert.deepEqual(await located.json(), { publication: { id, status: 'LOCATED' } });
  assert.equal((await patch({ status: 'LOCATED' })).status, 200);
  assert.equal(update.mock.callCount(), 1);
  assert.equal((await patch({ status: 'OPEN' })).status, 409);
  assert.equal((await patch({ status: 'CLOSED' })).status, 200);
  assert.equal((await patch({ status: 'LOCATED' })).status, 409);

  current = 'OPEN';
  assert.equal((await patch({ status: 'CLOSED' })).status, 200);

  current = 'OPEN';
  concurrentChange = true;
  assert.equal((await patch({ status: 'LOCATED' })).status, 409);
  assert.equal(current, 'CLOSED');
});

test('publicação de adulto exige consentimento e revisão independente, com fotos opcionais e revogação', async (t) => {
  const { baseUrl, ownerToken, otherToken } = await serverFor(t);
  const reviewer = 'revisor-ficticio';
  const previous = process.env.PUBLICATION_REVIEWER_IDS;
  process.env.PUBLICATION_REVIEWER_IDS = `${reviewer},${owner}`;
  t.after(() => {
    if (previous === undefined) delete process.env.PUBLICATION_REVIEWER_IDS;
    else process.env.PUBLICATION_REVIEWER_IDS = previous;
  });
  const reviewerToken = createAuthToken(reviewer);
  let reviewerExists = true;
  mockDelegate(t, prisma.user, 'findUnique', async (args: Prisma.UserFindUniqueArgs) =>
    args.where.id === owner || (args.where.id === reviewer && reviewerExists) ? { id: args.where.id } : null);
  const row = {
    ...publication, id, authorId: owner, status: 'OPEN', age: 17, createdAt: new Date(),
    lastContactDate: new Date('2026-10-03'), lastContactTime: new Date('1970-01-01T09:30:00Z'),
    visibility: 'PRIVATE', publishPhotos: false, reviewRequestId: null as string | null,
    photos: [{ position: 0 }], medical: 'Dado privado sintético',
    circumstances: 'Informação que nunca compõe o DTO público',
  };

  function matches(where: Prisma.PublicationWhereInput = {}): boolean {
    if (where.AND && Array.isArray(where.AND)) return where.AND.every(matches);
    if (where.OR) return where.OR.some(matches);
    return Object.entries(where).every(([key, value]) => {
      if (key === 'privateDetails') return row.privateDetails.responsibilityConfirmed;
      if (key === 'age' && value && typeof value === 'object' && 'gte' in value) return row.age >= Number(value.gte);
      if (key === 'authorId' && value && typeof value === 'object' && 'not' in value) return row.authorId !== value.not;
      return row[key as keyof typeof row] === value;
    });
  }

  mockDelegate(t, prisma.publication, 'findUnique', async (args: Prisma.PublicationFindUniqueArgs) =>
    matches(args.where) ? { ...row } : null);
  mockDelegate(t, prisma.publication, 'findMany', async (args: Prisma.PublicationFindManyArgs) =>
    matches(args.where) ? [{ ...row }] : []);
  mockDelegate(t, prisma.publication, 'count', async (args: Prisma.PublicationCountArgs) =>
    matches(args.where) ? 1 : 0);
  mockDelegate(t, prisma.publication, 'updateMany', async (args: Prisma.PublicationUpdateManyArgs) => {
    if (!matches(args.where)) return { count: 0 };
    Object.assign(row, args.data);
    return { count: 1 };
  });
  mockDelegate(t, prisma.publicationPhoto, 'findFirst', async (args: Prisma.PublicationPhotoFindFirstArgs) =>
    args.where?.publicationId === id && matches(args.where.publication as Prisma.PublicationWhereInput) ?
      { content: Buffer.from([1, 2, 3]) } : null);

  const get = (path: string, token?: string) =>
    fetch(baseUrl + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const patch = (path: string, body: unknown, token: string) => fetch(`${baseUrl}/${id}/${path}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const request = { action: 'request', consent: true, publishPhotos: true };
  const detail = '/' + id;
  const photo = detail + '/photos/0';
  assert.equal((await get(detail)).status, 401);
  assert.equal((await get(detail, otherToken)).status, 404);
  assert.equal((await get(photo)).status, 404);
  assert.deepEqual((await (await get('')).json()).publications, []);
  assert.equal((await patch('visibility', request, ownerToken)).status, 409);
  row.age = 21;
  assert.equal((await patch('visibility', request, otherToken)).status, 404);
  assert.equal((await patch('visibility', { ...request, consent: false }, ownerToken)).status, 400);
  assert.equal((await patch('visibility', request, ownerToken)).status, 200);
  assert.equal((await get(detail)).status, 401);
  assert.equal((await get(photo)).status, 404);
  assert.equal((await get(photo, reviewerToken)).status, 200);
  assert.equal((await get('/review-queue', otherToken)).status, 404);
  const queue = await (await get('/review-queue', reviewerToken)).json();
  const requestId = queue.publications[0].reviewRequestId;
  const approval = { requestId, decision: 'approve', authorizationVerified: true };
  assert.equal((await patch('review', { ...approval, authorizationVerified: false }, reviewerToken)).status, 400);
  assert.equal((await patch('review', approval, ownerToken)).status, 409);
  assert.equal((await patch('review', approval, otherToken)).status, 404);
  reviewerExists = false;
  assert.equal((await get('/review-queue', reviewerToken)).status, 404);
  assert.equal((await get(photo, reviewerToken)).status, 404);
  assert.equal((await patch('review', approval, reviewerToken)).status, 404);
  assert.equal(row.visibility, 'PENDING');
  reviewerExists = true;
  assert.equal((await patch('review', approval, reviewerToken)).status, 200);
  for (const token of [undefined, otherToken]) {
    const response = await get(detail, token);
    assert.equal(response.status, 200);
    const { publication: visible } = await response.json();
    assert.equal(visible.visibility, 'PUBLIC_APPROVED');
    assert.equal(visible.circumstances, null);
    assert.equal(visible.neighborhood, '');
    for (const field of ['reviewRequestId', 'authorId', 'reviewedBy', 'privateDetails', 'medical', 'contactPhone', 'lastKnownAddress']) {
      assert.equal(visible[field], undefined, field);
    }
    assert.equal(visible.isOwner, false);
    assert.equal(visible.photoUrl, `/api/publications${photo}`);
  }
  assert.equal((await (await get('')).json()).publications.length, 1);
  const image = await get(photo);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('cache-control'), 'private, no-store');
  assert.equal((await patch('status', { status: 'LOCATED' }, otherToken)).status, 404);
  assert.equal((await patch('status', { status: 'LOCATED' }, ownerToken)).status, 200);
  assert.equal((await patch('visibility', { action: 'revoke' }, ownerToken)).status, 200);
  assert.equal((await get(photo)).status, 404);
  assert.equal((await get(photo, ownerToken)).status, 200);
  assert.equal((await get(detail, otherToken)).status, 404);
  assert.deepEqual((await (await get('')).json()).publications, []);
  assert.equal((await patch('visibility', { ...request, publishPhotos: false }, ownerToken)).status, 200);
  assert.equal((await patch('review', approval, reviewerToken)).status, 409);
  assert.equal((await patch('review', { ...approval, requestId: row.reviewRequestId }, reviewerToken)).status, 200);
  assert.equal((await get(detail)).status, 200);
  assert.equal((await get(photo)).status, 404);
});
