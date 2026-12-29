'use client';

import { useRouter } from 'next/navigation';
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
  const router = useRouter();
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
    // Plain anchors in message bodies and menus can otherwise unload the
    // document. Let Next links and modified clicks handle themselves.
    const follow = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(a instanceof HTMLAnchorElement) || a.hasAttribute('download') ||
          (a.target && a.target !== '_self') || a.origin !== location.origin) return;
      if (!/^\/(spaces|chat|calls|explore|profile|settings|reels|posts|users|u|saved|starred|live)(\/|$)/.test(a.pathname)) return;
      e.preventDefault();
      router.push(a.pathname + a.search + a.hash);
    };
    document.addEventListener('click', follow);
    navigation?.addEventListener('navigate', protect);
    return () => {
      document.removeEventListener('click', follow);
      navigation?.removeEventListener('navigate', protect);
      delete document.documentElement.dataset.nebronCall;
      signal();
    };
  }, [active, router]);
  return null;
}
