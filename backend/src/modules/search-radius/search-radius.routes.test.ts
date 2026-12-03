import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { createAuthToken } from '../auth/auth.jwt';
import searchRadiusRoutes from './search-radius.routes';

test('POST /api/search-radius/calculate aceita consulta pública, valida entradas e calcula com relógio controlado', async (t) => {
  const fixedNow = new Date('2026-12-01T18:00:00.000Z');
  t.mock.timers.enable({ apis: ['Date'], now: fixedNow });

  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const app = express();
  app.use(express.json());
  app.use('/api/search-radius', searchRadiusRoutes);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(
    () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  );

  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/search-radius/calculate`;
  const token = createAuthToken('usuario-ficticio');

  const post = (data: unknown, bearer?: string) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify(data),
    });

  // Consulta anônima permitida, com rejeição de token inválido quando fornecido
  assert.equal(
    (
      await post({
        lastContactDate: '2026-12-01',
        lastContactTime: '16:00',
        likelyTransport: 'walking',
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await post(
        {
          lastContactDate: '2026-12-01',
          lastContactTime: '16:00',
          likelyTransport: 'walking',
        },
        'token-invalido',
      )
    ).status,
    401,
  );

  // Campos ausentes ou inválidos e rejeição de dados sensíveis extras
  const missingResponse = await post({ likelyTransport: 'walking' }, token);
  assert.equal(missingResponse.status, 400);

  const extraSensitive = await post(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '16:00',
      likelyTransport: 'walking',
      personName: 'Pessoa Fictícia',
    },
    token,
  );
  assert.equal(extraSensitive.status, 400);

  // Data futura
  const futureResponse = await post(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '15:30',
      likelyTransport: 'vehicle',
      timezone: '-03:00', // 18:30Z > 18:00Z
    },
    token,
  );
  assert.equal(futureResponse.status, 400);
  const futureBody = (await futureResponse.json()) as {
    error: string;
    details: Array<{ field: string; message: string }>;
  };
  assert.equal(futureBody.error, 'Dados inválidos');
  assert.equal(futureBody.details[0]?.field, 'lastContactTime');

  // Cálculo válido com fuso horário (-03:00 -> 13:30 local = 16:30Z -> 1.5h até 18:00Z)
  const okResponse = await post(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '13:30',
      likelyTransport: 'public-transport',
      timezone: '-03:00',
    },
    token,
  );
  assert.equal(okResponse.status, 200);
  const okBody = (await okResponse.json()) as {
    estimate: {
      available: boolean;
      status: string;
      hypotheticalSpeedKmh: number;
      radiusKm: number;
      elapsedTime: { totalHours: number };
      referenceTime: string;
      isAcademicSimulation: boolean;
      warnings: string[];
    };
  };
  assert.equal(okBody.estimate.available, true);
  assert.equal(okBody.estimate.status, 'available');
  assert.equal(okBody.estimate.hypotheticalSpeedKmh, 25);
  assert.equal(okBody.estimate.elapsedTime.totalHours, 1.5);
  assert.equal(okBody.estimate.radiusKm, 37.5);
  assert.equal(okBody.estimate.referenceTime, fixedNow.toISOString());
  assert.equal(okBody.estimate.isAcademicSimulation, true);
  assert.ok(okBody.estimate.warnings.length >= 1);

  // Deslocamento desconhecido
  const unknownResponse = await post(
    {
      lastContactDate: '2026-12-01',
      lastContactTime: '16:00',
      likelyTransport: 'unknown',
      timezone: 'UTC',
    },
    token,
  );
  assert.equal(unknownResponse.status, 200);
  const unknownBody = (await unknownResponse.json()) as {
    estimate: { available: boolean; status: string; radiusKm: number | null };
  };
  assert.equal(unknownBody.estimate.available, false);
  assert.equal(unknownBody.estimate.status, 'insufficient-data');
  assert.equal(unknownBody.estimate.radiusKm, null);

  // Acima de 24 horas
  const exceededResponse = await post(
    {
      lastContactDate: '2026-11-30',
      lastContactTime: '17:00',
      likelyTransport: 'vehicle',
      timezone: 'UTC',
    },
    token,
  );
  assert.equal(exceededResponse.status, 200);
  const exceededBody = (await exceededResponse.json()) as {
    estimate: {
      available: boolean;
      status: string;
      radiusKm: number | null;
      elapsedTime: { totalHours: number };
    };
  };
  assert.equal(exceededBody.estimate.available, false);
  assert.equal(exceededBody.estimate.status, 'window-exceeded');
  assert.equal(exceededBody.estimate.radiusKm, null);
  assert.equal(exceededBody.estimate.elapsedTime.totalHours, 25);
});
