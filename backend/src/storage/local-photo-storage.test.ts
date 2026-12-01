import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { LocalPhotoStorage } from './local-photo-storage';

test('salva, abre e exclui fotos apenas por chave interna', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'rede-busca-storage-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const storage = new LocalPhotoStorage(join(root, 'photos'));
  const content = Buffer.from([0x00, 0xff, 0x42]);

  const key = await storage.save(content);
  assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepEqual(Buffer.from(await storage.open(key)), content);

  const neighbor = join(root, key);
  await writeFile(neighbor, 'arquivo fictício');
  for (const invalid of ['', 'foto.jpg', '../' + key, '..\\' + key, neighbor]) {
    await assert.rejects(storage.open(invalid), /Chave de foto inválida/);
    await assert.rejects(storage.delete(invalid), /Chave de foto inválida/);
  }
  assert.equal(await readFile(neighbor, 'utf8'), 'arquivo fictício');

  await storage.delete(key);
  await assert.rejects(storage.open(key), { code: 'ENOENT' });
});
