import { createStore, delMany, get, keys, set } from 'idb-keyval';
import type { Paper } from '../parsing/model';

const store = createStore('paperback', 'kv');

export class StorageFullError extends Error {
  constructor() {
    super('Device storage is full');
    this.name = 'StorageFullError';
  }
}

const paperKey = (id: string) => `paper:${id}`;

export async function savePaper(p: Paper, images: { key: string; blob: Blob }[] = []): Promise<void> {
  const written: string[] = [];
  try {
    for (const img of images) {
      await set(img.key, img.blob, store);
      written.push(img.key);
    }
    await set(paperKey(p.id), p, store);
  } catch (err) {
    // Roll back anything already written for this paper.
    await delMany([...written, paperKey(p.id)], store).catch(() => undefined);
    if ((err as { name?: string } | null)?.name === 'QuotaExceededError') throw new StorageFullError();
    throw err;
  }
}

export function getPaper(id: string): Promise<Paper | undefined> {
  return get<Paper>(paperKey(id), store);
}

export async function deletePaper(id: string): Promise<void> {
  const prefix = `img:${id}:`;
  const all = await keys(store);
  const imgKeys = all.filter((k) => typeof k === 'string' && k.startsWith(prefix));
  await delMany([paperKey(id), ...imgKeys], store);
}

export function getImage(key: string): Promise<Blob | undefined> {
  return get<Blob>(key, store);
}

export async function clearAllPapers(): Promise<void> {
  const all = await keys(store);
  await delMany(
    all.filter((k) => typeof k === 'string' && (k.startsWith('paper:') || k.startsWith('img:'))),
    store,
  );
}
