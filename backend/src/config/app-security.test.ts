import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createApp } from '../app';
import { prisma } from './prisma';

test('API de produção aplica CORS, protege autenticação e limita tentativas por IP', async (t) => {
  const origin = 'https://frontend.example.com';
  const secret = randomBytes(32).toString('hex');
  const env = { NODE_ENV: 'production', FRONTEND_ORIGINS: origin, JWT_SECRET: secret, TRUST_PROXY_HOPS: '0' };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  process.env.FRONTEND_ORIGINS = 'https://*.example.com';
  assert.throws(createApp, /FRONTEND_ORIGINS/);
  process.env.FRONTEND_ORIGINS = origin;

  const user = { id: 'usuario-sintetico', name: 'Conta fictícia', email: 'teste@example.com', createdAt: new Date() };
  const password = 'Senha sintética 123!';
  let stored: string | undefined;
  let lookupCount = 0;
  const delegate = prisma.user;
  const { create, findUnique } = delegate;
  t.after(() => { Object.assign(delegate, { create, findUnique }); });
  Object.assign(delegate, {
    create: async (args: Parameters<typeof create>[0]) => {
      assert.equal(args.data.email, user.email);
      assert.ok(!args.select?.password);
      stored = args.data.password;
      assert.notEqual(stored, password);
      assert.equal(bcrypt.getRounds(stored), 10);
      assert.equal(await bcrypt.compare(password, stored), true);
      return user;
    },
    findUnique: async (args: Parameters<typeof findUnique>[0]) => {
      lookupCount++;
      if (args.where.email === user.email && stored) return { ...user, password: stored };
      return args.where.id === user.id ? user : null;
    },
  });

  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (path: string, body: object, forgedIp?: string) => fetch(`${base}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...(forgedIp && { 'X-Forwarded-For': forgedIp }) },
    body: JSON.stringify(body),
  });

  const health = await fetch(base + '/health', { headers: { Origin: 'https://untrusted.example.com' } });
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('access-control-allow-origin'), null);
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.equal(lookupCount, 0);
  const unknownRoute = await fetch(base + '/api/rota-inexistente');
  assert.equal(unknownRoute.status, 404);
  assert.deepEqual(await unknownRoute.json(), { error: 'Rota não encontrada' });
  const preflight = await fetch(base + '/api/publications/mine', {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);

  const registration = await post('register', { name: user.name, email: ' TESTE@EXAMPLE.COM ', password });
  assert.equal(registration.status, 201);
  assert.equal((await registration.json()).user.password, undefined);
  const oversized = await post('login', { email: user.email, password: '😀'.repeat(19) });
  assert.equal(oversized.status, 400);
  assert.equal(lookupCount, 0);

  const login = await post('login', { email: user.email, password });
  assert.equal(login.status, 200);
  assert.equal(login.headers.get('cache-control'), 'private, no-store');
  const { token, user: profile } = await login.json();
  assert.equal(profile.password, undefined);

  const otherTokens = [
    jwt.sign({}, secret, { algorithm: 'HS384', subject: user.id, expiresIn: '1h' }),
    jwt.sign({}, secret, { algorithm: 'HS256', subject: user.id, expiresIn: -60 }),
    jwt.sign({}, secret, { algorithm: 'HS256', subject: user.id }),
  ];
  for (const invalid of otherTokens) {
    const response = await fetch(base + '/api/auth/me', { headers: { Authorization: `Bearer ${invalid}` } });
    assert.equal(response.status, 401);
  }
  assert.equal(lookupCount, 1);
  const me = await fetch(base + '/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.id, user.id);

  const missingFields = await post('login', {});
  assert.equal(missingFields.status, 400);
  const validation = await missingFields.json();
  assert.match(validation.details[0].message, /inválid|esperado|recebido/i);

  for (let i = 0; i < 22; i++) {
    assert.equal((await post('login', {}, `198.51.100.${i + 1}`)).status, 400);
  }
  const limited = await post('login', { email: user.email, password }, '198.51.100.250');
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.equal(lookupCount, 2);
});
