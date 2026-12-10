'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Check,
  ChevronUp,
  Keyboard,
  LogOut,
  Phone,
  Settings,
  User,
  UserPlus,
} from 'lucide-react';
import { useProfile } from '@/hooks/use-profile';
import { useAuth } from '@/hooks/use-auth';
import { canAccessCreatorStudio } from '@/lib/creator-studio';
import { useChatStore } from '@/lib/chat-store';
import { apiFetch } from '@/lib/api';
import {
  PresenceStatusIcon,
  getPresenceBorderClass,
  getPresenceLabel,
} from '@/components/chat/presence-dot';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { openKeyboardShortcutsDialog } from '@/components/layout/keyboard-shortcuts-dialog';
import { normalizeStorageUrl } from '@/lib/utils';

export function SidebarUserMenu() {
  const { data: profile, isLoading } = useProfile();
  const { logout, isLoggingOut } = useAuth();
  const myPresenceState = useChatStore((s) => s.myPresenceState);
  const setMyPresenceState = useChatStore((s) => s.setMyPresenceState);
  const setMyPresenceOverride = useChatStore((s) => s.setMyPresenceOverride);

  const handleSelectStatus = async (next: 'active' | 'away' | 'focus' | 'hidden') => {
    const overrideValue = next === 'focus' || next === 'hidden' ? next : null;
    setMyPresenceOverride(overrideValue);
    setMyPresenceState(next);
    try {
      await apiFetch('/api/chat/presence/override', {
        method: 'PUT',
        body: JSON.stringify({ state: overrideValue }),
      });
    } catch {
      // Best-effort sync; WS visibility/heartbeat also maintains device state
    }
  };

  const userInitial = profile?.name
    ? profile.name[0].toUpperCase()
    : profile?.username
    ? profile.username[0].toUpperCase()
    : 'U';

  return (
    <div className="p-2.5 border-t border-border dark:border-zinc-800 bg-zinc-100/95 dark:bg-zinc-950 shrink-0">
      {isLoading ? (
        <div className="flex items-center space-x-3 p-1.5">
          <Skeleton className="h-8 w-8 rounded-full" />
          <div className="space-y-1">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid="sidebar-user-menu-trigger"
              className="w-full flex items-center justify-between p-1.5 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-900 transition-colors text-left"
            >
              <span className="sr-only">Account menu:</span>
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="relative shrink-0">
                  <Avatar className={`h-8 w-8 border border-border/60 dark:border-zinc-800 ${getPresenceBorderClass(myPresenceState)}`}>
                    {profile?.avatarUrl && (
                      <AvatarImage
                        src={normalizeStorageUrl(profile.avatarUrl)}
                        alt={profile.name || profile.username}
                      />
                    )}
                    <AvatarFallback className="text-xs font-semibold">{userInitial}</AvatarFallback>
                  </Avatar>
                  <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-background p-0.5 ring-1 ring-background">
                    <PresenceStatusIcon state={myPresenceState} size={10} />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate leading-tight">
                    {profile?.name || profile?.username || 'User'}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {getPresenceLabel(myPresenceState)} · @{profile?.username || 'user'}
                  </p>
                </div>
              </div>
              <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56" side="top">
            <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
              Status
            </DropdownMenuLabel>
            {(['active', 'away', 'focus', 'hidden'] as const).map((statusKey) => (
              <DropdownMenuItem
                key={statusKey}
                onClick={() => handleSelectStatus(statusKey)}
                className="cursor-pointer flex items-center justify-between"
                data-testid={`presence-option-${statusKey}`}
              >
                <span className="flex items-center gap-2">
                  <PresenceStatusIcon state={statusKey} size={14} />
                  <span>{getPresenceLabel(statusKey)}</span>
                </span>
                {myPresenceState === statusKey && <Check className="h-3.5 w-3.5 text-primary" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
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
            {canAccessCreatorStudio(profile) && (
              <DropdownMenuItem asChild>
                <Link href="/analytics" className="cursor-pointer">
                  <BarChart3 className="mr-2 h-4 w-4" />
                  <span>Analytics</span>
                </Link>
              </DropdownMenuItem>
            )}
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
            <DropdownMenuItem
              onClick={() => openKeyboardShortcutsDialog()}
              className="cursor-pointer flex items-center justify-between"
              data-testid="account-menu-shortcuts"
            >
              <span className="flex items-center">
                <Keyboard className="mr-2 h-4 w-4" />
                <span>Keyboard shortcuts</span>
              </span>
              <kbd
                aria-hidden="true"
                className="ml-2 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-muted border rounded"
              >
                ⌘?
              </kbd>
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
  );
}
