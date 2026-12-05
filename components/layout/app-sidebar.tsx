'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  MessageSquare,
  User,
  Settings,
  LogOut,
  ChevronUp,
  Phone,
  Star,
  Search,
  Keyboard,
  Home,
  Play,
  Bookmark,
  Compass,
  ShieldAlert,
  BarChart3,
  AtSign,
  Layers,
  QrCode,
  UserPlus,
  Radio,
} from 'lucide-react';
import { useProfile } from '@/hooks/use-profile';
import { useAuth } from '@/hooks/use-auth';
import { useConversations } from '@/hooks/use-conversations';
import { useMySpaces } from '@/hooks/useSpaces';
import { useSearchStore } from '@/lib/search-store';
import { useChatStore } from '@/lib/chat-store';
import { useLiveStore } from '@/lib/live-store';
import { useSpacesStore } from '@/lib/spaces-store';
import { chatApi } from '@/lib/chat-api';
import { socialApi } from '@/lib/social-api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, normalizeStorageUrl } from '@/lib/utils';

export function AppSidebar() {
  const pathname = usePathname();
  const { data: profile, isLoading } = useProfile();
  const { logout, isLoggingOut } = useAuth();
  const { conversations } = useConversations();
  const { data: mySpaces = [] } = useMySpaces();
  const openSearch = useSearchStore((state) => state.openSearch);
  const unreadMentionsCount = useChatStore((state) => state.unreadMentionsCount);
  const setUnreadMentionsCount = useChatStore((state) => state.setUnreadMentionsCount);
  const activeFollowedStreams = useLiveStore((s) => s.activeFollowedStreams);
  const unreadLiveCount = useLiveStore((s) => s.unreadLiveCount);
  const clearUnreadLive = useLiveStore((s) => s.clearUnreadLive);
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
    let cancelled = false;
    chatApi
      .listMentions({ limit: 20 })
      .then((res) => {
        if (cancelled) return;
        let lastVisit = 0;
        try {
          const raw = localStorage.getItem('nebron_mentions_last_visit');
          if (raw) lastVisit = new Date(raw).getTime();
        } catch {
          // Ignore storage error
        }
        const count = (res.data || []).filter(
          (m) => new Date(m.createdAt).getTime() > lastVisit
        ).length;
        setUnreadMentionsCount(count);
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

  const userInitial = profile?.name
    ? profile.name[0].toUpperCase()
    : profile?.username
    ? profile.username[0].toUpperCase()
    : 'U';

  const isChatActive = pathname.startsWith('/chat');

  return (
    <aside
      className={cn(
        'w-64 shrink-0 border-r bg-card flex flex-col select-none',
        dockEdge === 'top' ? 'h-full md:h-[calc(100vh-3.5rem)]' : 'h-screen sticky top-0'
      )}
    >
      {/* Brand Header */}
      <div className="h-16 shrink-0 border-b flex items-center px-6 space-x-2.5">
        <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground font-display font-semibold">
          N
        </div>
        <div className="flex flex-col">
          <span className="font-display font-semibold text-base leading-tight tracking-tight">
            Nebron
          </span>
          <span className="text-[11px] text-muted-foreground">
            Platform
          </span>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col justify-between">
        <div className="space-y-4">
          <div className="px-2">
            <h4 className="text-xs font-medium text-muted-foreground mb-2">
              Navigation
            </h4>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => openSearch()}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-accent/50 hover:text-foreground transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Search className="h-4 w-4" />
                  <span>Search</span>
                </div>
                <kbd aria-hidden="true" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-muted border rounded">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(
                    new KeyboardEvent('keydown', { key: '?', metaKey: true, bubbles: true })
                  );
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-accent/50 hover:text-foreground transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Keyboard className="h-4 w-4" />
                  <span>Shortcuts</span>
                </div>
                <kbd aria-hidden="true" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-muted border rounded">
                  ⌘?
                </kbd>
              </button>

              <Link
                prefetch
                href="/"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname === '/'
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <Home className="h-4 w-4" />
                <span>Home</span>
              </Link>

              <Link
                prefetch
                href="/reels"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/reels')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <Play className="h-4 w-4" />
                <span>Reels</span>
              </Link>

              <Link
                prefetch
                href="/live"
                onClick={() => clearUnreadLive()}
                data-testid="sidebar-live-nav"
                className={`flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/live')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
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
              </Link>

              <Link
                prefetch
                href="/saved"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/saved')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <Bookmark className="h-4 w-4" />
                <span>Saved</span>
              </Link>

              <Link
                prefetch
                href="/explore"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/explore')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <Compass className="h-4 w-4" />
                <span>Explore</span>
              </Link>

              <Link
                prefetch
                href="/spaces"
                data-testid="sidebar-nav-spaces"
                className={`flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/spaces')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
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
              </Link>

              <Link
                prefetch
                href="/chat"
                className={`flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isChatActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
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
              </Link>

              <Link
                href="/chat/mentions"
                className={`flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/chat/mentions')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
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
              </Link>

              <Link
                href="/starred"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/starred')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <Star className="h-4 w-4" />
                <span>Starred messages</span>
              </Link>

              <Link
                href="/calls"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/calls')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <Phone className="h-4 w-4" />
                <span>Calls</span>
              </Link>

              <Link
                prefetch
                href="/profile"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/profile')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <User className="h-4 w-4" />
                <span>Profile</span>
              </Link>

              <Link
                href="/scan"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/scan')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <QrCode className="h-4 w-4" />
                <span>Scan QR</span>
              </Link>

              <Link
                href="/analytics"
                className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/analytics')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                }`}
              >
                <BarChart3 className="h-4 w-4" />
                <span>Creator Studio</span>
              </Link>

              <Link
                prefetch
                href="/settings"
                className={`flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  pathname.startsWith('/settings')
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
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
              </Link>

              {profile?.isAdmin && (
                <Link
                  href="/admin"
                  className={`flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    pathname.startsWith('/admin')
                      ? 'bg-destructive/15 text-destructive font-semibold'
                      : 'text-destructive/80 hover:bg-destructive/10 hover:text-destructive'
                  }`}
                >
                  <ShieldAlert className="h-4 w-4" />
                  <span>Admin Dashboard</span>
                </Link>
              )}
            </nav>
          </div>
        </div>

        {/* Footer info */}
        <div className="px-2 text-[11px] text-muted-foreground">
          <p>Nebron Web Client</p>
          <p className="text-[10px] text-muted-foreground/60 mt-0.5">Real-time chat & groups</p>
        </div>
      </div>

      {/* Footer / User Menu */}
      <div className="p-3 border-t">
        {isLoading ? (
          <div className="flex items-center space-x-3 p-2">
            <Skeleton className="h-9 w-9 rounded-full" />
            <div className="space-y-1">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-accent transition-colors text-left"
              >
                <span className="sr-only">Account menu:</span>
                <div className="flex items-center space-x-3 min-w-0">
                  <Avatar className="h-9 w-9">
                    {profile?.avatarUrl && (
                      <AvatarImage src={normalizeStorageUrl(profile.avatarUrl)} alt={profile.name || profile.username} />
                    )}
                    <AvatarFallback>{userInitial}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate leading-tight">
                      {profile?.name || profile?.username || 'User'}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      @{profile?.username || 'user'}
                    </p>
                  </div>
                </div>
                <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56" side="top">
              <DropdownMenuLabel>My Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/profile" className="cursor-pointer">
                  <User className="mr-2 h-4 w-4" />
                  <span>View Profile</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/find-friends" className="cursor-pointer">
                  <UserPlus className="mr-2 h-4 w-4" />
                  <span>Find friends</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/analytics" className="cursor-pointer">
                  <BarChart3 className="mr-2 h-4 w-4" />
                  <span>Analytics</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/calls" className="cursor-pointer">
                  <Phone className="mr-2 h-4 w-4" />
                  <span>Calls</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings" className="cursor-pointer">
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => logout()}
                disabled={isLoggingOut}
                className="text-destructive focus:text-destructive cursor-pointer"
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>{isLoggingOut ? 'Logging out...' : 'Log out'}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </aside>
  );
}
