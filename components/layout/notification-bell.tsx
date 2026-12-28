'use client';

import { NotificationInbox } from './notification-inbox';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  Bell,
  CheckCheck,
  Heart,
  MessageSquare,
  PhoneIncoming,
  Radio,
  Settings,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuthStore } from '@/lib/auth-store';
import { useWsEvent } from '@/hooks/use-ws';
import {
  notificationsApi,
  resolveWebNotificationUrl,
  type NotificationItem,
  type NotificationListResponse,
} from '@/lib/notifications';
import { cn, normalizeStorageUrl } from '@/lib/utils';

function getNotificationIcon(type: string) {
  switch (type) {
    case 'chat.message.created':
      return MessageSquare;
    case 'voice.call.ringing':
      return PhoneIncoming;
    case 'core.post.liked':
      return Heart;
    case 'core.user.followed':
      return UserPlus;
    case 'core.live.started':
      return Radio;
    default:
      return Bell;
  }
}

function formatTimestamp(iso: string): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return 'just now';
  }
}

export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  const authStatus = useAuthStore((s) => s.status);
  const enabled = authStatus === 'authenticated';

  const unreadQuery = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.unreadCount(),
    enabled,
    staleTime: 15_000,
    refetchInterval: 60_000,
  });

  const listQuery = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => notificationsApi.list(50),
    enabled: enabled && open,
    staleTime: 10_000,
  });

  useWsEvent(
    'notification.created',
    React.useCallback(
      (payload?: { notification?: NotificationItem; unreadCount?: number }) => {
        if (typeof payload?.unreadCount === 'number') {
          queryClient.setQueryData(['notifications', 'unread-count'], {
            unreadCount: payload.unreadCount,
          });
        } else {
          queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
        }
        queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] });
      },
      [queryClient]
    )
  );

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: (res, id) => {
      queryClient.setQueryData(['notifications', 'unread-count'], {
        unreadCount: res.unreadCount,
      });
      queryClient.setQueryData<NotificationListResponse>(
        ['notifications', 'list'],
        (prev) =>
          prev
            ? {
                ...prev,
                unreadCount: res.unreadCount,
                notifications: prev.notifications.map((n) =>
                  n.id === id ? { ...n, read: true } : n
                ),
              }
            : prev
      );
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      queryClient.setQueryData(['notifications', 'unread-count'], { unreadCount: 0 });
      queryClient.setQueryData<NotificationListResponse>(
        ['notifications', 'list'],
        (prev) =>
          prev
            ? {
                ...prev,
                unreadCount: 0,
                notifications: prev.notifications.map((n) => ({ ...n, read: true })),
              }
            : prev
      );
    },
  });

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;
  const [tab, setTab] = React.useState('All');
  const items = (listQuery.data?.notifications ?? []).filter(n =>
    tab === 'All' || (tab === 'Unread' ? !n.read : n.type.startsWith('chat.'))
  );

  const handleItemClick = (item: NotificationItem) => {
    setOpen(false);
    if (!item.read) {
      markReadMutation.mutate(item.id);
    }
    const targetUrl = resolveWebNotificationUrl(item);
    router.push(targetUrl);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : 'Notifications'
          }
          data-testid="notification-bell-button"
          className={cn('relative h-9 w-9 rounded-full', className)}
        >
          <Bell className="h-4.5 w-4.5" />
          {unreadCount > 0 && (
            <span
              data-testid="notification-unread-badge"
              className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center leading-none shadow-sm"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        data-testid="notification-panel"
        className="w-[min(96vw,24rem)] p-0 overflow-hidden rounded-xl border bg-popover shadow-lg"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {unreadCount} new
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={unreadCount === 0 || markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
              className="h-7 px-2 text-xs gap-1"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Read alerts</span>
            </Button>
            <Link
              href="/settings/notifications"
              onClick={() => setOpen(false)}
              aria-label="Notification settings"
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <Settings className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="flex gap-1 border-b p-2">{['All','Unread','Chat','Mentions'].map(t =>
          <button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)} className="rounded-full px-3 py-1 text-xs aria-pressed:bg-muted">{t}</button>)}</div>
        <div className="max-h-[min(60dvh,28rem)] overflow-y-auto divide-y">
          {open && <NotificationInbox tab={tab} close={()=>setOpen(false)} />}
          {tab === 'Mentions' || tab === 'Chat' ? null : listQuery.isLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-start gap-3">
                  <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1.5">
              <Bell className="h-7 w-7 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-medium text-foreground">No other alerts</p>
              <p className="text-xs text-muted-foreground">
                New messages, calls, likes, comments, and live alerts will show up here.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const Icon = getNotificationIcon(item.type);
              const actorName =
                typeof item.data?.actorName === 'string' && item.data.actorName
                  ? item.data.actorName
                  : 'Nebron';
              const actorAvatar =
                typeof item.data?.actorAvatarUrl === 'string' && item.data.actorAvatarUrl
                  ? normalizeStorageUrl(item.data.actorAvatarUrl)
                  : null;
              const initial = actorName[0]?.toUpperCase() || 'N';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={cn(
                    'w-full text-left px-4 py-3 flex items-start gap-3 transition-colors hover:bg-muted/60',
                    !item.read && 'bg-primary/5'
                  )}
                >
                  <div className="relative shrink-0">
                    <Avatar className="h-9 w-9">
                      {actorAvatar && <AvatarImage src={actorAvatar} alt={actorName} />}
                      <AvatarFallback className="text-xs">{initial}</AvatarFallback>
                    </Avatar>
                    <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-background border flex items-center justify-center">
                      <Icon className="h-2.5 w-2.5 text-primary" />
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          'text-xs leading-snug text-foreground line-clamp-2',
                          !item.read ? 'font-semibold' : 'font-medium'
                        )}
                      >
                        {item.title}
                      </p>
                      {!item.read && (
                        <span
                          aria-label="Unread"
                          className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0"
                        />
                      )}
                    </div>
                    {item.body && (
                      <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                        {item.body}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground/80 mt-1">
                      {formatTimestamp(item.createdAt)}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
