'use client';

import dynamic from 'next/dynamic';

import * as React from 'react';
import { NavLink } from '@/components/layout/nav-link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  User,
  Settings,
  Phone,
  Star,
  Search,
  Home,
  Play,
  Bookmark,
  Compass,
  ShieldAlert,
  BarChart3,
  AtSign,
  Layers,
  Radio,
  Bot,
} from 'lucide-react';
import { useProfile } from '@/hooks/use-profile';
import { useConversations } from '@/hooks/use-conversations';
import { useMySpaces } from '@/hooks/useSpaces';
import { useSearchStore } from '@/lib/search-store';
import { useChatStore } from '@/lib/chat-store';
import { useLiveStore } from '@/lib/live-store';
import { useSpacesStore } from '@/lib/spaces-store';
import { chatApi } from '@/lib/chat-api';
import { socialApi } from '@/lib/social-api';
import { Badge } from '@/components/ui/badge';
import { SidebarUserMenu } from '@/components/layout/sidebar-user-menu';
import { cn } from '@/lib/utils';
import { canAccessCreatorStudio } from '@/lib/creator-studio';

const VoiceChannelPanel = dynamic(() => import('@/components/spaces/voice-channel-panel').then((m) => m.VoiceChannelPanel), { ssr: false });

export function AppSidebar() {
  const pathname = usePathname();
  const { data: profile } = useProfile();
  const { conversations } = useConversations();
  const { data: mySpaces = [] } = useMySpaces();
  const openSearch = useSearchStore((state) => state.openSearch);
  const unreadMentionsCount = useChatStore((state) => state.unreadMentionsCount);
  const setUnreadMentionsCount = useChatStore((state) => state.setUnreadMentionsCount);
  const activeFollowedStreams = useLiveStore((s) => s.activeFollowedStreams);
  const unreadLiveCount = useLiveStore((s) => s.unreadLiveCount);
  const clearUnreadLive = useLiveStore((s) => s.clearUnreadLive);
  const inVoice = useSpacesStore((s) => Boolean(s.activeVoice));
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const hasFollowedLive = activeFollowedStreams.length > 0 || unreadLiveCount > 0;
  const pendingFollowRequestsCount = useChatStore(
    (state) => state.pendingFollowRequestsCount
  );
  const setPendingFollowRequestsCount = useChatStore(
    (state) => state.setPendingFollowRequestsCount
  );

  React.useEffect(() => {
    let cancelled = false;
    socialApi
      .listIncomingRequests({ limit: 30 })
      .then((res) => {
        if (!cancelled) {
          setPendingFollowRequestsCount(res.data?.length ?? 0);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [setPendingFollowRequestsCount]);

  React.useEffect(() => {
    // Hydrate cached count immediately and throttle network call to once per 60s
    const w = window as unknown as { __nebronLastMentionsSync?: number };
    const cached = localStorage.getItem('nebron:unread-mentions-count');
    if (cached !== null) {
      const n = Number(cached);
      if (!Number.isNaN(n)) setUnreadMentionsCount(n);
    }
    if (Date.now() - (w.__nebronLastMentionsSync ?? 0) < 60_000) return;
    w.__nebronLastMentionsSync = Date.now();
    let cancelled = false;
    chatApi
      .listMentions({ limit: 20 })
      .then((res) => {
        if (cancelled) return;
        const count =
          typeof res.unreadCount === 'number'
            ? res.unreadCount
            : (res.data || []).filter((m) => !m.isRead).length;
        setUnreadMentionsCount(count);
        try {
          localStorage.setItem('nebron:unread-mentions-count', String(count));
        } catch {
          // ignore
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [setUnreadMentionsCount]);

  const totalUnread = conversations.reduce(
    (sum, c) => sum + (c.unreadCount || 0),
    0
  );

  const isChatActive = pathname.startsWith('/chat');

  return (
    <aside
      data-testid="home-sidebar"
      className={cn(
        'workspace-sidebar w-64 shrink-0 border-r border-border dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 flex flex-col select-none',
        dockEdge === 'top' ? 'h-full md:h-[calc(100vh-3.5rem)]' : 'h-screen sticky top-0'
      )}
    >
      {/* Brand Header */}
      <div className="h-14 shrink-0 border-b border-border dark:border-zinc-800 px-4 flex items-center space-x-2.5 bg-zinc-100/90 dark:bg-zinc-950">
        <img
          src="/logo-icon.jpg"
          alt="Nebron"
          className="h-8 w-8 rounded-lg object-cover ring-1 ring-white/10 shrink-0"
        />
        <div className="flex flex-col">
          <span className="font-display font-semibold text-sm leading-tight tracking-tight">
            Nebron
          </span>
          <span className="text-[11px] text-muted-foreground">
            Platform
          </span>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="flex-1 overflow-y-auto px-2 py-3 flex flex-col justify-between">
        <div className="space-y-4">
          <div className="px-1">
            <h4 className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Navigation
            </h4>
            <nav className="space-y-0.5">
              <button
                type="button"
                onClick={() => openSearch()}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Search className="h-4 w-4" />
                  <span>Search</span>
                </div>
                <kbd aria-hidden="true" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-muted border rounded">
                  ⌘K
                </kbd>
              </button>

              <NavLink
                href="/"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname === '/'
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <Home className="h-4 w-4" />
                <span>Home</span>
              </NavLink>

              <NavLink
                href="/reels"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/reels')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <Play className="h-4 w-4" />
                <span>Reels</span>
              </NavLink>

              <NavLink
                href="/live"
                onClick={() => clearUnreadLive()}
                data-testid="sidebar-live-nav"
                className={`flex items-center justify-between px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/live')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <span className="flex items-center space-x-3">
                  <span className="relative">
                    <Radio className={cn('h-4 w-4 text-red-500', hasFollowedLive && 'animate-pulse')} />
                    {hasFollowedLive && (
                      <span
                        data-testid="sidebar-live-dot"
                        className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 animate-pulse"
                      />
                    )}
                  </span>
                  <span>Live</span>
                </span>
                {unreadLiveCount > 0 && (
                  <span
                    data-testid="sidebar-live-badge"
                    className="rounded-full bg-red-600 text-white px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums"
                  >
                    {unreadLiveCount > 9 ? '9+' : unreadLiveCount}
                  </span>
                )}
              </NavLink>

              <NavLink
                href="/saved"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/saved')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <Bookmark className="h-4 w-4" />
                <span>Saved</span>
              </NavLink>

              <NavLink
                href="/explore"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/explore')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <Compass className="h-4 w-4" />
                <span>Explore</span>
              </NavLink>

              <NavLink
                href="/spaces"
                data-testid="sidebar-nav-spaces"
                className={`flex items-center justify-between px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/spaces')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Layers className="h-4 w-4" />
                  <span>Spaces</span>
                </div>
                {mySpaces.length > 0 && (
                  <Badge
                    variant="secondary"
                    className="h-4 min-w-4 px-1.5 py-0 text-[10px] rounded-full flex items-center justify-center font-semibold"
                  >
                    {mySpaces.length}
                  </Badge>
                )}
              </NavLink>

              <NavLink
                href="/apps"
                data-testid="sidebar-nav-apps"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/apps')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <Bot className="h-4 w-4" />
                <span>App Directory</span>
              </NavLink>

              <NavLink
                href="/chat"
                className={`flex items-center justify-between px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  isChatActive
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <MessageSquare className="h-4 w-4" />
                  <span>Messages</span>
                </div>
                {totalUnread > 0 && (
                  <Badge
                    variant="default"
                    className="h-4 min-w-4 px-1.5 py-0 text-[10px] rounded-full flex items-center justify-center font-bold"
                  >
                    {totalUnread > 99 ? '99+' : totalUnread}
                  </Badge>
                )}
              </NavLink>

              <NavLink
                href="/chat/mentions"
                className={`flex items-center justify-between px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/chat/mentions')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <AtSign className="h-4 w-4" />
                  <span>Mentions</span>
                </div>
                {unreadMentionsCount > 0 && (
                  <Badge
                    variant="default"
                    className="h-4 min-w-4 px-1.5 py-0 text-[10px] rounded-full flex items-center justify-center font-bold"
                  >
                    {unreadMentionsCount > 99 ? '99+' : unreadMentionsCount}
                  </Badge>
                )}
              </NavLink>

              <NavLink
                href="/starred"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/starred')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <Star className="h-4 w-4" />
                <span>Starred messages</span>
              </NavLink>

              <NavLink
                href="/calls"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/calls')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <Phone className="h-4 w-4" />
                <span>Calls</span>
              </NavLink>

              <NavLink
                href="/profile"
                className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/profile')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <User className="h-4 w-4" />
                <span>Profile</span>
              </NavLink>

              {canAccessCreatorStudio(profile) && (
                <NavLink
                  href="/analytics"
                  data-testid="sidebar-creator-studio-link"
                  className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                    pathname.startsWith('/analytics')
                      ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                      : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                  }`}
                >
                  <BarChart3 className="h-4 w-4" />
                  <span>Creator Studio</span>
                </NavLink>
              )}

              <NavLink
                href="/settings"
                className={`flex items-center justify-between px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/settings')
                    ? 'bg-zinc-200/80 dark:bg-zinc-800/80 text-foreground'
                    : 'text-muted-foreground hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-foreground'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Settings className="h-4 w-4" />
                  <span>Settings</span>
                </div>
                {pendingFollowRequestsCount > 0 && (
                  <Badge
                    variant="default"
                    className="h-4 min-w-4 px-1.5 py-0 text-[10px] rounded-full flex items-center justify-center font-bold"
                  >
                    {pendingFollowRequestsCount > 99 ? '99+' : pendingFollowRequestsCount}
                  </Badge>
                )}
              </NavLink>

              {profile?.isAdmin && (
                <NavLink
                  href="/admin"
                  className={`flex items-center space-x-3 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                    pathname.startsWith('/admin')
                      ? 'bg-destructive/15 text-destructive font-semibold'
                      : 'text-destructive/80 hover:bg-destructive/10 hover:text-destructive'
                  }`}
                >
                  <ShieldAlert className="h-4 w-4" />
                  <span>Admin Dashboard</span>
                </NavLink>
              )}
            </nav>
          </div>
        </div>
      </div>

      {inVoice && <VoiceChannelPanel />}
      <SidebarUserMenu />
    </aside>
  );
}
