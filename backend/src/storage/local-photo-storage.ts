import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { PhotoStorage } from './photo-storage';

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export class LocalPhotoStorage implements PhotoStorage {
  constructor(private readonly directory: string) {}

  async save(content: Uint8Array): Promise<string> {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const key = randomUUID();
    const path = this.pathForKey(key);
    const file = await open(path, 'wx', 0o600);
    try {
      try {
        await file.writeFile(content);
      } finally {
        await file.close();
      }
    } catch (error) {
      await unlink(path);
      throw error;
    }
    return key;
  }

  async open(key: string): Promise<Uint8Array> {
    const path = this.pathForKey(key);
    if (!(await lstat(path)).isFile()) {
      throw new Error('A chave não identifica um arquivo de foto');
    }
    return readFile(path);
  }

  async delete(key: string): Promise<void> {
    await unlink(this.pathForKey(key));
  }

  private pathForKey(key: string): string {
    if (typeof key !== 'string' || !uuidV4.test(key)) {
      throw new Error('Chave de foto inválida');
    }
    return join(this.directory, key);
  }
}
