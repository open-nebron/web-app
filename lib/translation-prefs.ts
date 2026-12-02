'use client';

import * as React from 'react';

export const AUTO_TRANSLATE_STORAGE_KEY = 'nebron_auto_translate';
const AUTO_TRANSLATE_EVENT = 'nebron:auto-translate-change';

export function getAutoTranslateEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AUTO_TRANSLATE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAutoTranslateEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTO_TRANSLATE_STORAGE_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent<boolean>(AUTO_TRANSLATE_EVENT, { detail: enabled }));
  } catch {
    // Ignore storage errors
  }
}

export function useAutoTranslatePreference(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = React.useState(false);

  React.useEffect(() => {
    setEnabled(getAutoTranslateEnabled());
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') {
        setEnabled(detail);
      } else {
        setEnabled(getAutoTranslateEnabled());
      }
    };
    window.addEventListener(AUTO_TRANSLATE_EVENT, handler);
    return () => window.removeEventListener(AUTO_TRANSLATE_EVENT, handler);
  }, []);

  const update = React.useCallback((next: boolean) => {
    setAutoTranslateEnabled(next);
    setEnabled(next);
  }, []);

  return [enabled, update];
}
