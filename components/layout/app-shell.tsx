'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Layers, Menu, X } from 'lucide-react';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav';
import { SpaceRail } from '@/components/spaces/space-rail';
import { ChannelSidebar } from '@/components/spaces/channel-sidebar';
import { useSpacesStore } from '@/lib/spaces-store';
import { Button } from '@/components/ui/button';

const SpaceVoiceHost = dynamic(
  () =>
    import('@/components/spaces/voice-channel-panel').then(
      (m) => m.SpaceVoiceHost
    ),
  { ssr: false }
);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeVoice = useSpacesStore((s) => s.activeVoice);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  const { spaceId, channelId } = useMemo(() => {
    const spaceMatch = pathname.match(/^\/spaces\/([0-9a-fA-F]{24})(?:\/|$)/);
    const channelMatch = pathname.match(
      /^\/spaces\/([0-9a-fA-F]{24})\/channels\/([0-9a-fA-F]{24})(?:\/|$)/
    );
    return {
      spaceId: spaceMatch?.[1],
      channelId: channelMatch?.[2],
    };
  }, [pathname]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    // Edge-swipe back only when gesture begins within 28px of left screen edge
    if (touch.clientX <= 28) {
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    } else {
      swipeStartRef.current = null;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const end = e.changedTouches[0];
    const dx = end.clientX - start.x;
    const dy = Math.abs(end.clientY - start.y);
    const dt = Date.now() - start.time;
    if (dx > 80 && dy < 60 && dt < 500 && pathname !== '/') {
      router.back();
    }
  };

  return (
    <div
      className="flex min-h-screen bg-background"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Desktop Sidebar */}
      <div className="hidden md:flex shrink-0">
        {spaceId ? (
          <ChannelSidebar spaceId={spaceId} activeChannelId={channelId} />
        ) : (
          <AppSidebar />
        )}
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-modal flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative flex z-dropdown h-full bg-card shadow-xl">
            <SpaceRail activeSpaceId={spaceId} orientation="vertical" />
            {spaceId ? (
              <ChannelSidebar spaceId={spaceId} activeChannelId={channelId} />
            ) : (
              <AppSidebar />
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-2 right-2 h-11 w-11"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="flex md:hidden items-center justify-between gap-2 px-3 py-1.5 border-b bg-card sticky top-0 z-sticky">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </Button>
            <span className="text-sm font-semibold text-foreground truncate">
              {spaceId ? 'Space Navigation' : 'Nebron'}
            </span>
          </div>
          {!spaceId && (
            <Button asChild variant="outline" size="sm" className="h-9 min-h-[44px] px-3 text-xs gap-1.5 shrink-0">
              <Link href="/spaces" prefetch>
                <Layers className="w-3.5 h-3.5" />
                <span>Spaces</span>
              </Link>
            </Button>
          )}
        </div>
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 pb-16 md:pb-24 outline-none">
          {children}
        </main>
      </div>

      {/* Desktop macOS-style floating bottom dock */}
      <SpaceRail
        activeSpaceId={spaceId}
        orientation="dock"
        sidebarInsetClass={spaceId ? 'md:left-60' : 'md:left-64'}
      />

      <MobileBottomNav />

      {/* Persistent LiveKit voice connection across channel transitions */}
      {activeVoice && <SpaceVoiceHost />}
    </div>
  );
}
