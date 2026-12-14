import { describe, expect, it } from 'vitest';
import { buildPlayerData } from '../../src/player/data';
import { createBrowserHost } from '../../src/player/host';
import { loadFromStorage, saveToStorage, storageKey } from '../../src/player/storage';
import type { StorageLike } from '../../src/player/storage';

const lessonSrc = `@title Storage test
@problem
Test persistence.

@step Step 1
@work
work one

@step Step 2
@work
work two
`;

function memoryStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe('player storage and browser host', () => {
  const data = buildPlayerData(lessonSrc);

  it('saves and loads valid state', async () => {
    const store = memoryStorage();
    const host = createBrowserHost(data, store);
    host.save(data.id, { v: 1, rung: 1, position: 1, visited: [0, 1], attempts: {}, order: {} });
    const loaded = await host.load(data.id);
    expect(loaded).toEqual({ v: 1, rung: 1, position: 1, visited: [0, 1], attempts: {}, order: {} });
  });

  it('treats missing attempts as {} for SCORM compatibility', () => {
    const store = memoryStorage();
    store.setItem(storageKey(data.id), JSON.stringify({ v: 1, id: data.id, rung: 1, position: 0, visited: [0] }));
    const loaded = loadFromStorage(data, store);
    expect(loaded?.attempts).toEqual({});
  });

  it('returns null on bad JSON, wrong version, wrong id, or out-of-range rung/position', () => {
    const store = memoryStorage();
    const key = storageKey(data.id);

    store.setItem(key, '{bad json');
    expect(loadFromStorage(data, store)).toBeNull();

    store.setItem(key, JSON.stringify({ v: 2, id: data.id, rung: 0, position: 0, visited: [] }));
    expect(loadFromStorage(data, store)).toBeNull();

    store.setItem(key, JSON.stringify({ v: 1, id: 'wrong-id', rung: 0, position: 0, visited: [] }));
    expect(loadFromStorage(data, store)).toBeNull();

    store.setItem(key, JSON.stringify({ v: 1, id: data.id, rung: 99, position: 0, visited: [] }));
    expect(loadFromStorage(data, store)).toBeNull();

    store.setItem(key, JSON.stringify({ v: 1, id: data.id, rung: 0, position: 5, visited: [] }));
    expect(loadFromStorage(data, store)).toBeNull();
  });

  it('never throws when storage throws', async () => {
    const broken: StorageLike = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('quota'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    const host = createBrowserHost(data, broken);
    expect(() => saveToStorage(data.id, { v: 1, rung: 0, position: 0, visited: [] }, broken)).not.toThrow();
    expect(() => host.save(data.id, { v: 1, rung: 0, position: 0, visited: [] })).not.toThrow();
    expect(() => host.clear(data.id)).not.toThrow();
    await expect(host.load(data.id)).resolves.toBeNull();
  });
});
