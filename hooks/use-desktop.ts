'use client';

import { useSyncExternalStore } from 'react';

const desktop = '(min-width: 768px)';
const wide = '(min-width: 1024px)';

function subscribe(query: string, onChange: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const subscribeDesktop = (onChange: () => void) => subscribe(desktop, onChange);
const subscribeWide = (onChange: () => void) => subscribe(wide, onChange);

export function useWideScreen() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(wide).matches, () => false);
}

export function useDesktop() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(desktop).matches, () => false);
}
