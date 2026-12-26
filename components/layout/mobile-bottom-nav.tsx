'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Home, Search, Play, MessageSquare, Radio, User } from 'lucide-react';
import { useConversations } from '@/hooks/use-conversations';
import { liveApi } from '@/lib/live-api';
import { useLiveStore } from '@/lib/live-store';
import { cn } from '@/lib/utils';

const BASE_ITEMS = [
  { href: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
  { href: '/search', label: 'Search', icon: Search, match: (p: string) => p.startsWith('/search') },
  { href: '/reels', label: 'Reels', icon: Play, match: (p: string) => p.startsWith('/reels') },
  { href: '/chat', label: 'Chat', icon: MessageSquare, match: (p: string) => p.startsWith('/chat') },
  { href: '/profile', label: 'Profile', icon: User, match: (p: string) => p.startsWith('/profile') },
] as const;

const LIVE_ITEM = {
  href: '/live',
  label: 'Live',
  icon: Radio,
  match: (p: string) => p.startsWith('/live'),
};

/**
 * Sticky mobile bottom navigation bar with dynamic Live slot between Reels and Chat
 * when live streams or followed live broadcasts are active.
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const { conversations } = useConversations();
  const activeFollowedStreams = useLiveStore((s) => s.activeFollowedStreams);
  const unreadLiveCount = useLiveStore((s) => s.unreadLiveCount);
  const clearUnreadLive = useLiveStore((s) => s.clearUnreadLive);

  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Only fetch /live/streams on mobile where this bottom nav is actually visible
  // (WS events invalidate ['live-streams'] in real time — no polling needed!)
  const { data: liveStreams = [] } = useQuery({
    queryKey: ['live-streams', 'live'],
    queryFn: () => liveApi.listStreams({ status: 'live', limit: 20 }),
    enabled: isMobile,
    staleTime: 2 * 60 * 1000,
    refetchInterval: false,
    refetchOnWindowFocus: false,
  });

  const showLiveItem = liveStreams.length > 0 || activeFollowedStreams.length > 0 || pathname.startsWith('/live');

  const navItems = React.useMemo(() => {
    if (!showLiveItem) return [...BASE_ITEMS];
    return [BASE_ITEMS[0], BASE_ITEMS[1], BASE_ITEMS[2], LIVE_ITEM, BASE_ITEMS[3], BASE_ITEMS[4]];
  }, [showLiveItem]);

  const totalUnread = React.useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );

  return (
    <nav
      aria-label="Mobile navigation"
      data-testid="mobile-bottom-nav"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 pb-[env(safe-area-inset-bottom)]"
    >
      <div className={cn('grid h-14', showLiveItem ? 'grid-cols-6' : 'grid-cols-5')}>
        {navItems.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          const isChat = href === '/chat';
          const isLive = href === '/live';
          return (
            <Link
              key={href}
              href={href}
              prefetch
              onClick={isLive ? () => clearUnreadLive() : undefined}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              data-testid={isLive ? 'mobile-nav-live-item' : undefined}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[44px] text-[10px] font-medium transition-colors',
                active
                  ? 'text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <div className="relative">
                <Icon
                  className={cn(
                    'w-5 h-5',
                    active && 'stroke-[2.5]',
                    isLive && liveStreams.length > 0 && 'text-red-500'
                  )}
                />
                {isChat && totalUnread > 0 && (
                  <span
                    aria-label={`${totalUnread} unread messages`}
                    className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center"
                  >
                    {totalUnread > 9 ? '9+' : totalUnread}
                  </span>
                )}
                {isLive && (liveStreams.length > 0 || unreadLiveCount > 0) && (
                  <span
                    data-testid="mobile-nav-live-dot"
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-red-500 animate-pulse"
                  />
                )}
              </div>
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
