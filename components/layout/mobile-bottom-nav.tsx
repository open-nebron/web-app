'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, Play, MessageSquare, User } from 'lucide-react';
import { useConversations } from '@/hooks/use-conversations';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
  { href: '/search', label: 'Search', icon: Search, match: (p: string) => p.startsWith('/search') },
  { href: '/reels', label: 'Reels', icon: Play, match: (p: string) => p.startsWith('/reels') },
  { href: '/chat', label: 'Chat', icon: MessageSquare, match: (p: string) => p.startsWith('/chat') },
  { href: '/profile', label: 'Profile', icon: User, match: (p: string) => p.startsWith('/profile') },
] as const;

/**
 * Sticky mobile bottom navigation bar (5 items max) with 44x44px touch targets
 * and safe-area bottom inset padding.
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const { conversations } = useConversations();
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
      <div className="grid grid-cols-5 h-14">
        {NAV_ITEMS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          const isChat = href === '/chat';
          return (
            <Link
              key={href}
              href={href}
              prefetch
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[44px] text-[10px] font-medium transition-colors',
                active
                  ? 'text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <div className="relative">
                <Icon className={cn('w-5 h-5', active && 'stroke-[2.5]')} />
                {isChat && totalUnread > 0 && (
                  <span
                    aria-label={`${totalUnread} unread messages`}
                    className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center"
                  >
                    {totalUnread > 9 ? '9+' : totalUnread}
                  </span>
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
