import { keysApi } from '@/lib/keys-api';

export interface PeerKeySummary {
  total: number;
  withKeys: string[];
  withoutKeys: string[];
  statusMap: Record<string, boolean>;
  mode: 'encrypted' | 'partial' | 'plaintext';
}

interface CacheEntry {
  hasKeys: boolean;
  expiresAt: number;
}

const KEY_TRUE_TTL_MS = 15_000;
const KEY_FALSE_TTL_MS = 2_000;

const peerKeyCache = new Map<string, CacheEntry>();

export function isPeerCacheNegative(userId: string): boolean {
  return peerKeyCache.get(userId)?.hasKeys === false;
}

export function invalidatePeerKeyCache(userId?: string): void {
  if (userId) {
    peerKeyCache.delete(userId);
    return;
  }
  peerKeyCache.clear();
}

export function buildPeerKeySummary(
  userIds: string[],
  statusMap: Record<string, boolean>
): PeerKeySummary {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const withKeys: string[] = [];
  const withoutKeys: string[] = [];
  const normalizedMap: Record<string, boolean> = {};

  for (const uid of unique) {
    const has = Boolean(statusMap[uid]);
    normalizedMap[uid] = has;
    if (has) {
      withKeys.push(uid);
    } else {
      withoutKeys.push(uid);
    }
  }

  let mode: 'encrypted' | 'partial' | 'plaintext' = 'plaintext';
  if (unique.length === 0) {
    mode = 'encrypted';
  } else if (withKeys.length === unique.length) {
    mode = 'encrypted';
  } else if (withKeys.length > 0) {
    mode = 'partial';
  } else {
    mode = 'plaintext';
  }

  return {
    total: unique.length,
    withKeys,
    withoutKeys,
    statusMap: normalizedMap,
    mode,
  };
}

export async function getPeerKeyStatus(
  userIds: string[],
  options?: {
    bypassCache?: boolean;
    bypassUnkeyedCache?: boolean;
    keysApiClient?: {
      getUsersKeyStatus?: (ids: string[]) => Promise<{ status: Record<string, boolean> }>;
      getUserKeys: (id: string) => Promise<{ devices?: unknown[] }>;
    };
  }
): Promise<PeerKeySummary> {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  const api = options?.keysApiClient ?? keysApi;
  if (unique.length === 0) {
    return buildPeerKeySummary([], {});
  }

  const now = Date.now();
  const statusMap: Record<string, boolean> = {};
  const toFetch: string[] = [];

  for (const uid of unique) {
    if (options?.bypassCache) {
      toFetch.push(uid);
      continue;
    }
    const cached = peerKeyCache.get(uid);
    if (
      cached &&
      cached.expiresAt > now &&
      !(options?.bypassUnkeyedCache && !cached.hasKeys)
    ) {
      statusMap[uid] = cached.hasKeys;
      continue;
    }
    toFetch.push(uid);
  }

  if (toFetch.length > 0) {
    let batchResolved = false;
    if (typeof api.getUsersKeyStatus === 'function') {
      try {
        const res = await api.getUsersKeyStatus(toFetch);
        const serverMap = res?.status || {};
        for (const uid of toFetch) {
          const has = Boolean(serverMap[uid]);
          statusMap[uid] = has;
          peerKeyCache.set(uid, {
            hasKeys: has,
            expiresAt: Date.now() + (has ? KEY_TRUE_TTL_MS : KEY_FALSE_TTL_MS),
          });
        }
        batchResolved = true;
      } catch {
        batchResolved = false;
      }
    }

    if (!batchResolved) {
      await Promise.all(
        toFetch.map(async (uid) => {
          try {
            const res = await api.getUserKeys(uid);
            const has = Boolean(res?.devices && res.devices.length > 0);
            statusMap[uid] = has;
            peerKeyCache.set(uid, {
              hasKeys: has,
              expiresAt: Date.now() + (has ? KEY_TRUE_TTL_MS : KEY_FALSE_TTL_MS),
            });
          } catch {
            statusMap[uid] = false;
          }
        })
      );
    }
  }

  return buildPeerKeySummary(unique, statusMap);
}
