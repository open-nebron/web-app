'use client';

import { useSyncExternalStore } from 'react';

const desktop = '(min-width: 768px)';

function subscribe(onChange: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

export function useDesktop() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(desktop).matches, () => false);
}
