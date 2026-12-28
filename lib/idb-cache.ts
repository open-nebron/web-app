'use client';

import type { QueryClient } from '@tanstack/react-query';

const DB_NAME = 'nebron-rq-cache-v1';
const DB_VERSION = 1;
const STORE_NAME = 'entries';
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_MESSAGE_THREADS = 20;
const DEBOUNCE_MS = 2500;
const TRIM_EVERY_N_FLUSHES = 25;

const PERSIST_PREFIXES = new Set([
  'conversations',
  'messages',
  'spaces',
  'user',
  'user-by-username',
  'profile',
  'stories',
  'recommendations',
  'feed',
  'saved',
  'explore',
  'live-streams',
]);

interface CachedRecord {
  key: string; // `${userId}::${queryHash}`
  userId: string;
  queryKey: readonly unknown[];
  data: unknown;
  dataUpdatedAt: number;
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          store.createIndex('by_user', 'userId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
  return cachedDbPromise;
}

function shouldPersist(queryKey: readonly unknown[]): boolean {
  const head = queryKey[0];
  return typeof head === 'string' && PERSIST_PREFIXES.has(head);
}

/**
 * Keep persisted infinite message queries compact so IndexedDB hydration stays <10ms.
 */
function compactData(queryKey: readonly unknown[], data: unknown): unknown {
  if (queryKey[0] === 'messages' && data && typeof data === 'object') {
    const inf = data as { pages?: Array<{ data?: unknown[]; hasMore?: boolean }>; pageParams?: unknown[] };
    if (Array.isArray(inf.pages) && inf.pages.length > 0) {
      const firstPage = inf.pages[0];
      const trimmed = Array.isArray(firstPage?.data)
        ? firstPage.data.slice(0, 40)
        : [];
      return {
        pages: [{ ...firstPage, data: trimmed }],
        pageParams: [inf.pageParams?.[0]],
      };
    }
  }
  return data;
}

export async function hydrateQueryCacheFromIdb(
  queryClient: QueryClient,
  userId: string
): Promise<number> {
  const db = await openDb();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_user');
      const req = index.getAll(IDBKeyRange.only(userId));
      const now = Date.now();

      req.onsuccess = () => {
        const rows = (req.result || []) as CachedRecord[];
        let hydrated = 0;

        for (const row of rows) {
          if (!row?.queryKey || row.data === undefined) continue;
          if (now - (row.dataUpdatedAt || 0) > MAX_AGE_MS) {
            try {
              store.delete(row.key);
            } catch {
              // ignore
            }
            continue;
          }
          // Only hydrate if query doesn't already have fresher in-memory data
          const existing = queryClient.getQueryState(row.queryKey);
          if (!existing || (existing.dataUpdatedAt || 0) < (row.dataUpdatedAt || 0)) {
            queryClient.setQueryData(row.queryKey, row.data, {
              updatedAt: row.queryKey[0] === 'messages' ? 1 : row.dataUpdatedAt,
            });
            hydrated += 1;
          }
        }
        resolve(hydrated);
      };
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export function attachIdbQueryPersister(
  queryClient: QueryClient,
  userId: string
): () => void {
  const pending = new Map<string, CachedRecord>();
  let flushTimer: number | null = null;
  let flushCount = 0;
  let disposed = false;

  const flush = async () => {
    flushTimer = null;
    if (disposed || pending.size === 0) return;
    const batch = Array.from(pending.values());
    pending.clear();

    const db = await openDb();
    if (!db) return;

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const rec of batch) {
        try {
          store.put(rec);
        } catch {
          // ignore non-cloneable payloads
        }
      }

      // Trim oldest message threads infrequently so normal message updates never trigger full IDB scans
      flushCount += 1;
      const hasMsg = batch.some((r) => r.queryKey[0] === 'messages');
      if (hasMsg && flushCount % TRIM_EVERY_N_FLUSHES === 0) {
        const idx = store.index('by_user');
        const allReq = idx.getAll(IDBKeyRange.only(userId));
        allReq.onsuccess = () => {
          const msgRows = ((allReq.result || []) as CachedRecord[])
            .filter((r) => r.queryKey[0] === 'messages')
            .sort((a, b) => (b.dataUpdatedAt || 0) - (a.dataUpdatedAt || 0));
          for (const old of msgRows.slice(MAX_MESSAGE_THREADS)) {
            try {
              store.delete(old.key);
            } catch {
              // ignore
            }
          }
        };
      }
    } catch {
      // ignore quota/private-mode errors
    }
  };

  const unsub = queryClient.getQueryCache().subscribe((event) => {
    if (disposed) return;
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    const query = event.query;
    if (!shouldPersist(query.queryKey)) return;
    if (query.state.data === undefined) return;

    const key = `${userId}::${query.queryHash}`;
    pending.set(key, {
      key,
      userId,
      queryKey: query.queryKey,
      data: compactData(query.queryKey, query.state.data),
      dataUpdatedAt: query.state.dataUpdatedAt || Date.now(),
    });

    if (flushTimer === null) {
      flushTimer = window.setTimeout(() => {
        void flush();
      }, DEBOUNCE_MS);
    }
  });

  return () => {
    disposed = true;
    unsub();
    if (flushTimer !== null) {
      window.clearTimeout(flushTimer);
      void flush();
    }
  };
}

export async function clearIdbCache(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
