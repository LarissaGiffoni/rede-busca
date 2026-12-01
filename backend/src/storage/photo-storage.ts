export interface PhotoStorage {
  save(content: Uint8Array): Promise<string>;
  open(key: string): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
}
