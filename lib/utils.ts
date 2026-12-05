import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const STORAGE_URL_RE = /^https?:\/\/([^/?#]+)(\/nebron-media(?:\/.*)?)$/i;

/**
 * Normalizes MinIO/storage and ephemeral Cloudflare tunnel media URLs so assets
 * remain loadable across restarts and across localhost / HTTPS tunnel origins.
 */
export function normalizeStorageUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (typeof window === 'undefined') return url;

  const { hostname, origin } = window.location;
  const currentHost = hostname || 'localhost';
  const isLocalHost = LOOPBACK_HOSTS.has(currentHost);

  if (url.includes('//minio:9000')) {
    if (isLocalHost) {
      return url.replace('//minio:9000', `//${currentHost}:9000`);
    }
    const idx = url.indexOf('/nebron-media');
    return idx !== -1 ? `${origin}${url.slice(idx)}` : url;
  }

  const match = STORAGE_URL_RE.exec(url);
  if (!match) return url;

  const [, rawHostPort, storagePath] = match;
  const urlHost = rawHostPort.split(':')[0].toLowerCase();

  // Rewrite ephemeral trycloudflare media URLs pointing to an old tunnel
  if (urlHost.endsWith('.trycloudflare.com') && urlHost !== currentHost.toLowerCase()) {
    const hasObjectKey = storagePath.length > '/nebron-media/'.length;
    if (!hasObjectKey) {
      return '';
    }
    if (!isLocalHost) {
      return `${origin}${storagePath}`;
    }
    return `http://${currentHost}:9000${storagePath}`;
  }

  // When browsing via remote/HTTPS tunnel, rewrite localhost:9000 URLs to same-origin proxy
  if (
    !isLocalHost &&
    (urlHost === 'localhost' || urlHost === '127.0.0.1' || urlHost === 'minio')
  ) {
    return `${origin}${storagePath}`;
  }

  return url;
}

const QUICK_FIX_URL_PREFIX_RE =
  /^https?:\/\/(?:minio:9000|(?:localhost|127\.0\.0\.1):9000|[a-z0-9-]+\.trycloudflare\.com)\/nebron-media(?:\/.*)?$/i;

/**
 * Recursively rewrites stale tunnel / internal MinIO URLs inside API JSON responses.
 */
export function normalizeMediaUrlsDeep<T>(value: T): T {
  if (typeof window === 'undefined' || value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return QUICK_FIX_URL_PREFIX_RE.test(value)
      ? (normalizeStorageUrl(value) as unknown as T)
      : value;
  }
  if (Array.isArray(value)) {
    let changed = false;
    const mapped = value.map((item) => {
      const next = normalizeMediaUrlsDeep(item);
      if (next !== item) changed = true;
      return next;
    });
    return (changed ? mapped : value) as unknown as T;
  }
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const next = normalizeMediaUrlsDeep(v);
      if (next !== v) changed = true;
      out[k] = next;
    }
    return (changed ? out : value) as T;
  }
  return value;
}
