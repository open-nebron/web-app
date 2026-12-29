'use client';
import { ActivitySync } from '@/hooks/use-activity';
import * as Sheet from '@radix-ui/react-dialog';
import { useSearchStore } from '@/lib/search-store';
import { FloatingCall } from '@/components/call/floating-call';
import { WorkspaceControls } from './workspace-controls';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Layers, Menu, X } from 'lucide-react';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav';
import { NotificationBell } from '@/components/layout/notification-bell';
import { SpaceRail } from '@/components/spaces/space-rail';
import { useDesktop } from '@/hooks/use-desktop';
import { ChannelEvents, ChannelSidebar } from '@/components/spaces/channel-sidebar';
import { spacesApi } from '@/lib/spaces-api';
import {
  DOCK_ALIGN_STORAGE_KEY,
  DOCK_EDGE_STORAGE_KEY,
  isImmersiveDockRoute,
  useSpacesStore,
  type DockAlign,
  type DockEdge,
} from '@/lib/spaces-store';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const MiniChat = dynamic(() => import('@/components/chat/mini-chat').then(m => m.MiniChat), { ssr:false });
const SpaceVoiceHost = dynamic(
  () =>
    import('@/components/spaces/voice-channel-panel').then(
      (m) => m.SpaceVoiceHost
    ),
  { ssr: false }
);
const VoiceChannelPanel = dynamic(
  () =>
    import('@/components/spaces/voice-channel-panel').then(
      (m) => m.VoiceChannelPanel
    ),
  { ssr: false }
);

// Only the connection boundary follows room changes. Page and drawer state stay outside.
export const VoiceSession = React.memo(function VoiceSession() {
  const joined = useSpacesStore((s) => Boolean(s.activeVoice));
  return joined ? <SpaceVoiceHost /> : null;
});

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeVoice = useSpacesStore((s) => s.activeVoice);
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const setDockEdge = useSpacesStore((s) => s.setDockEdge);
  const setDockAlign = useSpacesStore((s) => s.setDockAlign);
  const desktop = useDesktop();
  const dragStart = useRef(0);
  useEffect(() => {
    const show = () => {
      const bells = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-testid="notification-bell-button"]'));
      (bells.find(b => b.offsetWidth) || bells[0])?.click();
    };
    window.addEventListener('notifications', show);
    return () => window.removeEventListener('notifications', show);
  }, []);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  useEffect(() => {
    try {
      const savedEdge = localStorage.getItem(DOCK_EDGE_STORAGE_KEY) as DockEdge | null;
      if (savedEdge === 'bottom' || savedEdge === 'left' || savedEdge === 'right' || savedEdge === 'top') {
        setDockEdge(savedEdge);
      }
      const savedAlign = localStorage.getItem(DOCK_ALIGN_STORAGE_KEY) as DockAlign | null;
      if (savedAlign === 'start' || savedAlign === 'center' || savedAlign === 'end') {
        setDockAlign(savedAlign);
      }
    } catch {
      // Ignore storage error
    }
  }, [setDockEdge, setDockAlign]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Auto-rejoin space VC if a hard page refresh / RSC fallback occurred while connected
  const rejoinAttemptedRef = useRef(false);
  useEffect(() => {
    if (rejoinAttemptedRef.current) return;
    rejoinAttemptedRef.current = true;
    if (useSpacesStore.getState().activeVoice) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem('nebron:active-voice');
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as {
        spaceId?: string;
        spaceName?: string;
        channelId?: string;
        channelName?: string;
      };
      if (!saved.spaceId || !saved.channelId) return;
      spacesApi
        .joinVoiceChannel(saved.spaceId, saved.channelId)
        .then((res) => {
          if (useSpacesStore.getState().activeVoice || sessionStorage.getItem('nebron:active-voice') !== raw) return;
          useSpacesStore.getState().setActiveVoice({
            spaceId: saved.spaceId!,
            spaceName: saved.spaceName || 'Space',
            channelId: saved.channelId!,
            channelName: saved.channelName || 'Voice',
            roomName: res.roomName,
            livekitUrl: res.livekitUrl,
            token: res.token,
            canPublish: res.canPublish,
            canPublishVideo: res.canPublishVideo,
            videoLimitReached: res.videoLimitReached,
            serverMuted: res.serverMuted,
            serverDeafened: res.serverDeafened,
            isAfkChannel: res.isAfkChannel,
            joinedAt: new Date().toISOString(),
          });
        })
        .catch(() => {
          try {
            if (sessionStorage.getItem('nebron:active-voice') === raw) sessionStorage.removeItem('nebron:active-voice');
          } catch {
            // ignore
          }
        });
    } catch {
      try {
        sessionStorage.removeItem('nebron:active-voice');
      } catch {
        // ignore
      }
    }
  }, []);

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
    if (!activeVoice && dx > 80 && dy < 60 && dt < 500 && pathname !== '/') {
      router.back();
    }
  };

  const sidebarInsetClass = 'md:left-[var(--sidebar-width,256px)]';
  const isTopDocked = dockEdge === 'top';
  const isImmersive = isImmersiveDockRoute(pathname);

  const desktopSidebar = desktop && (
    <div className="hidden md:flex shrink-0">
      {dockEdge === 'left' && (
        <SpaceRail activeSpaceId={spaceId} sidebarInsetClass={sidebarInsetClass} />
      )}
      {spaceId ? (
        <ChannelSidebar spaceId={spaceId} activeChannelId={channelId} />
      ) : (
        <AppSidebar />
      )}
    </div>
  );

  const mainSection = (
    <div
      className={cn(
        'flex-1 flex flex-col min-w-0',
        (isTopDocked || isImmersive) && 'md:min-h-0 md:h-full'
      )}
    >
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
        <div className="flex items-center gap-2 shrink-0">
          <NotificationBell />
          {!spaceId && (
            <Button asChild variant="outline" size="sm" className="h-9 min-h-[44px] px-3 text-xs gap-1.5 shrink-0">
              <Link href="/spaces" prefetch>
                <Layers className="w-3.5 h-3.5" />
                <span>Spaces</span>
              </Link>
            </Button>
          )}
        </div>
      </div>
      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          'flex-1 min-w-0 pb-16 outline-none',
          isImmersive
            ? 'md:overflow-hidden md:min-h-0 md:pb-0'
            : isTopDocked
            ? 'md:overflow-y-auto md:pb-6'
            : dockEdge === 'bottom'
            ? 'md:pb-24'
            : 'md:pb-0'
        )}
      >
        {children}
      </main>
    </div>
  );

  return (
    <div
      className={cn(
        'bg-background',
        isTopDocked
          ? 'flex flex-col min-h-screen md:h-screen md:overflow-hidden'
          : isImmersive
          ? 'flex min-h-screen md:h-screen md:overflow-hidden'
          : 'flex min-h-screen'
      )}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <ActivitySync />
      <WorkspaceControls />
      <MiniChat />
      {spaceId && <ChannelEvents spaceId={spaceId} activeChannelId={channelId} />}
      {desktop && isTopDocked && (
        <SpaceRail activeSpaceId={spaceId} sidebarInsetClass={sidebarInsetClass} />
      )}

      {isTopDocked ? (
        <div className="flex flex-1 min-h-0">
          {desktopSidebar}
          {mainSection}
        </div>
      ) : (
        <>
          {desktopSidebar}
          {mainSection}
          {desktop && dockEdge === 'right' && (
            <div className="hidden md:flex shrink-0">
              <SpaceRail activeSpaceId={spaceId} sidebarInsetClass={sidebarInsetClass} />
            </div>
          )}
        </>
      )}

      {/* Mobile Navigation Drawer */}
      {!desktop && (
        <Sheet.Root open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <Sheet.Portal>
            <Sheet.Overlay className="fixed inset-0 z-modal bg-black/60"/>
            <Sheet.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-modal flex h-[88dvh] flex-col overflow-hidden rounded-t-3xl bg-card pb-[env(safe-area-inset-bottom)] shadow-xl motion-safe:animate-in motion-safe:slide-in-from-bottom duration-200">
              <Sheet.Title className="sr-only">Navigation menu</Sheet.Title>
              <div className="touch-none py-3" onTouchStart={e=>{dragStart.current=e.touches[0].clientY}}
                onTouchEnd={e=>{if(e.changedTouches[0].clientY-dragStart.current>55)setMobileNavOpen(false)}}>
                <div className="mx-auto h-1 w-12 rounded-full bg-foreground/30" />
              </div>
              <div className="flex gap-2 px-3 pb-3 pr-14 text-xs [&>*]:rounded-full [&>*]:bg-muted [&>*]:p-3">
                <button onClick={()=>{setMobileNavOpen(false);requestAnimationFrame(()=>useSearchStore.getState().openSearch())}}>Search</button>
                <Sheet.Close asChild><Link href="/spaces">Spaces</Link></Sheet.Close>
                <Sheet.Close asChild><Link href="/chat/mentions">Mentions</Link></Sheet.Close>
              </div>
              <div className="flex min-h-0 flex-1 overflow-hidden [&>aside]:h-full [&>aside]:flex-1">
            <SpaceRail activeSpaceId={spaceId} forceVertical />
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
            </Sheet.Content>
          </Sheet.Portal>
        </Sheet.Root>
      )}

      {/* Desktop macOS-style floating bottom dock */}
      {desktop && dockEdge === 'bottom' && (
        <SpaceRail
          activeSpaceId={spaceId}
          sidebarInsetClass={sidebarInsetClass}
        />
      )}

      {!desktop && <MobileBottomNav />}

      {activeVoice && (
        <FloatingCall kind="space"><VoiceChannelPanel /></FloatingCall>
      )}
    </div>
  );
}
