/**
 * Web fallback for storage.ts (replaces react-native-mmkv with localStorage).
 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryFallback = new Map<string, string>();

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function createPrefixedStorage(prefix: string): KeyValueStorage {
  return {
    getItem: (key) => {
      const fullKey = `${prefix}:${key}`;
      if (hasLocalStorage()) return window.localStorage.getItem(fullKey);
      return memoryFallback.get(fullKey) ?? null;
    },
    setItem: (key, value) => {
      const fullKey = `${prefix}:${key}`;
      if (hasLocalStorage()) {
        window.localStorage.setItem(fullKey, value);
      } else {
        memoryFallback.set(fullKey, value);
      }
    },
    removeItem: (key) => {
      const fullKey = `${prefix}:${key}`;
      if (hasLocalStorage()) {
        window.localStorage.removeItem(fullKey);
      } else {
        memoryFallback.delete(fullKey);
      }
    },
  };
}

const QUERY_CACHE_PREFIX = 'stitchflow.query-cache';
const APP_PREFIX = 'stitchflow.app';

/** Persisted TanStack Query cache. Cleared on sign-out. */
export const queryCacheStorage: KeyValueStorage = createPrefixedStorage(QUERY_CACHE_PREFIX);

/** App state that outlives a session: the upload queue and settings. */
export const appStorage: KeyValueStorage = createPrefixedStorage(APP_PREFIX);

/** Deletes everything in the query-cache namespace. */
export function clearQueryCacheStorage(): void {
  const prefix = `${QUERY_CACHE_PREFIX}:`;
  if (hasLocalStorage()) {
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(prefix)) keysToDelete.push(key);
    }
    for (const key of keysToDelete) window.localStorage.removeItem(key);
    return;
  }
  for (const key of memoryFallback.keys()) {
    if (key.startsWith(prefix)) memoryFallback.delete(key);
  }
}
