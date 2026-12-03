'use client';

import { useCrypto } from '@/hooks/use-crypto';

/**
 * Mounts the background Signal E2E crypto worker lifecycle once authenticated.
 */
export function E2EInitializer() {
  useCrypto();
  return null;
}
