import { createStore, delMany, get, getMany, keys, set, setMany } from 'idb-keyval';
import type { Paper } from '../parsing/model';

const store = createStore('paperback', 'kv');

export class StorageFullError extends Error {
  constructor() {
    super('Device storage is full');
    this.name = 'StorageFullError';
  }
}

const paperKey = (id: string) => `paper:${id}`;

const imagePrefix = (id: string) => `img:${id}:`;

async function imageKeys(id: string): Promise<string[]> {
  const prefix = imagePrefix(id);
  return (await keys(store)).filter((k): k is string => typeof k === 'string' && k.startsWith(prefix));
}

/**
 * Saves the paper and its images. On failure nothing that existed before is lost: new keys
 * are deleted and overwritten images are restored. The paper itself is one atomic `set`.
 * On success, images of a previous copy that the new paper no longer uses are deleted.
 */
export async function savePaper(p: Paper, images: { key: string; blob: Blob }[] = []): Promise<void> {
  const before = new Set(await imageKeys(p.id));
  const overwritten = images.map((i) => i.key).filter((k) => before.has(k));
  const oldBlobs = overwritten.length ? await getMany<Blob>(overwritten, store) : [];
  const previous = new Map(overwritten.map((k, i) => [k, oldBlobs[i]]));
  const written: string[] = [];
  try {
    for (const img of images) {
      written.push(img.key);
      await set(img.key, img.blob, store);
    }
    await set(paperKey(p.id), p, store);
  } catch (err) {
    // Free the space taken by new keys first, then put back the images we replaced.
    await delMany(written.filter((k) => !before.has(k)), store).catch(() => undefined);
    const restore = written.filter((k) => previous.get(k) !== undefined).map((k) => [k, previous.get(k)]);
    if (restore.length) await setMany(restore as [string, Blob][], store).catch(() => undefined);
    if ((err as { name?: string } | null)?.name === 'QuotaExceededError') throw new StorageFullError();
    throw err;
  }
  const used = new Set(images.map((i) => i.key));
  const orphans = [...before].filter((k) => !used.has(k));
  if (orphans.length) await delMany(orphans, store).catch(() => undefined);
}

export function getPaper(id: string): Promise<Paper | undefined> {
  return get<Paper>(paperKey(id), store);
}

export async function deletePaper(id: string): Promise<void> {
  await delMany([paperKey(id), ...(await imageKeys(id))], store);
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
