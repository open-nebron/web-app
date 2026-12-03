const LOCAL_OPTIMIZED_HOSTS = new Set(['localhost', '127.0.0.1', 'minio']);

/**
 * Returns true if the URL is served from localhost/internal storage and safe for next/image optimization.
 */
export function canOptimizeImageSrc(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('data:') || src.startsWith('blob:')) return false;
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  try {
    const parsed = new URL(src);
    return LOCAL_OPTIMIZED_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Throttles high-frequency callbacks (such as scroll listeners) to ~60fps (16ms).
 */
export function throttle16ms<T extends (...args: never[]) => void>(fn: T): ((...args: Parameters<T>) => void) & { cancel: () => void } {
  let lastRun = 0;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let latestArgs: Parameters<T> | null = null;

  const throttled = (...args: Parameters<T>) => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const remaining = 16 - (now - lastRun);
    latestArgs = args;

    if (remaining <= 0) {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      lastRun = now;
      fn(...args);
      latestArgs = null;
    } else if (timerId === null) {
      timerId = setTimeout(() => {
        lastRun = typeof performance !== 'undefined' ? performance.now() : Date.now();
        timerId = null;
        if (latestArgs) {
          fn(...latestArgs);
          latestArgs = null;
        }
      }, remaining);
    }
  };

  throttled.cancel = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    latestArgs = null;
  };

  return throttled;
}
