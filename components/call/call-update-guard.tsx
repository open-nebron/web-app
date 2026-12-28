'use client';

import { useEffect } from 'react';
import { useCallStore } from '@/lib/call-store';
import { useSpacesStore } from '@/lib/spaces-store';
import { toast } from '@/components/ui/use-toast';

interface DocumentNavigation extends Event {
  destination: { url: string; sameDocument: boolean };
  userInitiated: boolean;
  downloadRequest: string | null;
  navigationType: string;
}

// Next may fall back to a document navigation when a new deployment replaces a route chunk.
export function CallUpdateGuard() {
  const calling = useCallStore((s) => s.state.kind !== 'idle');
  const joined = useSpacesStore((s) => Boolean(s.activeVoice));
  const active = calling || joined;
  useEffect(() => {
    if (!active) return;
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const signal = () => window.dispatchEvent(new Event('nebron-call-change'));
    document.documentElement.dataset.nebronCall = 'active';
    signal();
    const protect = (event: Event) => {
      const e = event as DocumentNavigation;
      if (
        !e.cancelable ||
        e.defaultPrevented ||
        e.userInitiated ||
        e.destination.sameDocument ||
        e.navigationType === 'traverse' ||
        e.downloadRequest != null
      )
        return;
      const target = new URL(e.destination.url);
      if (
        target.origin !== location.origin ||
        /^\/(api|auth|login|logout|register|oauth)(\/|$)/.test(target.pathname)
      )
        return;
      e.preventDefault();
      toast({
        title: 'Call kept connected',
        description: 'This page needs a reload. Open it again after your call.',
      });
    };
    navigation?.addEventListener('navigate', protect);
    return () => {
      navigation?.removeEventListener('navigate', protect);
      delete document.documentElement.dataset.nebronCall;
      signal();
    };
  }, [active]);
  return null;
}
