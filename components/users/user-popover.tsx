'use client';
import { LiveActivity } from '@/components/profile/live-activity';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  PresenceDot,
  PresenceStatusIcon,
  getPresenceLabel,
  resolveEffectivePresenceState,
} from '@/components/chat/presence-dot';
import { useUser } from '@/hooks/use-user';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { usePresence } from '@/hooks/use-presence';
import { useAuthStore } from '@/lib/auth-store';
import { chatApi } from '@/lib/chat-api';
import { toast } from '@/components/ui/use-toast';
import { MessageSquare, QrCode, ShieldAlert, VolumeX, UserCheck } from 'lucide-react';
import { FollowButton } from '@/components/social/FollowButton';
import { ConnectedSocials } from '@/components/profile/connected-socials';
import { ProfileQrDialog } from '@/components/social/profile-qr-dialog';
import { normalizeStorageUrl } from '@/lib/utils';
import { BlockUserMenu } from './block-user-menu';

export interface UserPopoverBotProfile {
  botId?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  description?: string | null;
}

export interface UserPopoverSpaceContext {
  spaceId: string;
  nickname?: string | null;
  roles?: Array<{ id: string; name: string; color: string | null; position: number }>;
  canManageNicknames?: boolean;
  canKick?: boolean;
  onUpdateNickname?: (userId: string, nickname: string | null) => Promise<void> | void;
  onKick?: (userId: string) => Promise<void> | void;
}

interface UserPopoverProps {
  userId: string;
  children: React.ReactNode;
  spaceContext?: UserPopoverSpaceContext;
  botProfile?: UserPopoverBotProfile;
}

export function UserPopover({ userId, children, spaceContext, botProfile }: UserPopoverProps) {
  const router = useRouter();
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const [open, setOpen] = useState(false);
  const isBot = Boolean(botProfile || userId.startsWith('bot:'));
  const { data: user, isLoading } = useUser(open && !isBot ? userId : undefined);
  const presence = usePresence(open && !isBot ? userId : undefined);
  const [isStartingChat, setIsStartingChat] = useState(false);

  const isSelf = !isBot && currentUserId === userId;

  const handleStartChat = async () => {
    if (isSelf) return;
    try {
      setIsStartingChat(true);
      const res = await chatApi.createDirect(userId);
      if (!res.conversationId) {
        throw new Error('Could not resolve conversation ID');
      }
      setOpen(false);
      router.push(`/chat/${res.conversationId}`);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not open chat',
        description: err.message || 'Failed to start conversation',
      });
    } finally {
      setIsStartingChat(false);
    }
  };

  const botDisplayName =
    botProfile?.name?.trim() ||
    userId.replace(/^bot:/, '').slice(0, 8) ||
    'Bot';
  const displayName = isBot ? botDisplayName : user?.name || user?.username || 'User';
  const initial = (displayName[0] || (isBot ? 'B' : 'U')).toUpperCase();
  const resolvedBotAvatar = botProfile?.avatarUrl
    ? normalizeStorageUrl(botProfile.avatarUrl)
    : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-80 p-4 shadow-xl" align="start">
        {isBot ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <Avatar className="w-14 h-14 border border-border">
                  {resolvedBotAvatar && (
                    <AvatarImage src={resolvedBotAvatar} alt={displayName} />
                  )}
                  <AvatarFallback className="font-semibold text-lg">{initial}</AvatarFallback>
                </Avatar>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-base truncate">{displayName}</span>
                  <span className="inline-flex items-center rounded bg-blue-600 text-white px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shrink-0">
                    BOT
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">Nebron Application</p>
              </div>
            </div>
            {botProfile?.description && (
              <p className="text-xs text-foreground/80 line-clamp-3 leading-relaxed">
                {botProfile.description}
              </p>
            )}
          </div>
        ) : isLoading ? (
          <div className="flex items-center gap-3 animate-pulse">
            <div className="w-12 h-12 rounded-full bg-muted" />
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-muted rounded w-24" />
              <div className="h-3 bg-muted rounded w-16" />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between">
              <div className="relative">
                <Avatar className="w-14 h-14 border border-border">
                  <AvatarImage src={user?.avatarUrl || undefined} alt={displayName} />
                  <AvatarFallback className="font-semibold text-lg">{initial}</AvatarFallback>
                </Avatar>
                <div className="absolute bottom-0 right-0">
                  <PresenceDot status={presence.status} state={presence.state} size="md" />
                </div>
              </div>

              {!isSelf && (
                <BlockUserMenu userId={userId} userName={displayName} />
              )}
            </div>

            <div>
              <Link
                href={`/${user?.username || ''}`}
                className="font-semibold text-base hover:underline line-clamp-1 inline-flex items-center gap-1"
                onClick={() => setOpen(false)}
              >
                {spaceContext?.nickname || displayName}
                <VerifiedBadge verified={user?.verified} category={user?.verificationCategory} size="sm" />
                {(() => {
                  const effective = resolveEffectivePresenceState(
                    presence.status,
                    presence.state ??
                      (user as { presence?: 'active' | 'away' | 'focus' | 'hidden' | 'offline' } | undefined)?.presence
                  );
                  const label = effective === 'focus' ? 'Focus Mode' : getPresenceLabel(effective);
                  return (
                    <span title={label} aria-label={label} className="inline-flex items-center">
                      <PresenceStatusIcon state={effective} size={13} />
                    </span>
                  );
                })()}
              </Link>
              {spaceContext?.nickname && (
                <p className="text-[11px] text-muted-foreground">{displayName}</p>
              )}
              {user?.username && (
                <p className="text-xs text-muted-foreground">@{user.username}</p>
              )}
            </div>

            {spaceContext?.roles && spaceContext.roles.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {spaceContext.roles.map((r) => (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium text-foreground"
                  >
                    <svg className="w-1.5 h-1.5 shrink-0" viewBox="0 0 8 8" aria-hidden="true">
                      <circle cx="4" cy="4" r="4" fill={r.color || '#94A3B8'} />
                    </svg>
                    {r.name}
                  </span>
                ))}
              </div>
            )}

            {user?.bio && (
              <p className="text-xs text-foreground/80 line-clamp-3 leading-relaxed">
                {user.bio}
              </p>
            )}

            {open && !isBot && <LiveActivity userId={userId} />}
            <ConnectedSocials accounts={user?.connectedAccounts} />

            {user && (user.followerCount !== undefined || user.followingCount !== undefined) && (
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>
                  <strong className="text-foreground">{user.followerCount ?? 0}</strong> Followers
                </span>
                <span>
                  <strong className="text-foreground">{user.followingCount ?? 0}</strong> Following
                </span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1 border-t">
              {!isSelf ? (
                <>
                  <FollowButton
                    userId={userId}
                    initialIsFollowing={user?.isFollowedByViewer}
                    initialFollowerCount={user?.followerCount}
                    size="sm"
                    className="flex-1 h-8 text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 gap-1.5 h-8 text-xs"
                    onClick={handleStartChat}
                    disabled={isStartingChat}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {isStartingChat ? 'Opening...' : 'Chat'}
                  </Button>
                  {user && (
                    <ProfileQrDialog
                      profile={{
                        userId,
                        username: user.username,
                        name: user.name,
                        avatarUrl: user.avatarUrl,
                        verified: user.verified,
                        verificationCategory: user.verificationCategory,
                        isPrivate: user.isPrivate,
                      }}
                      trigger={
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 shrink-0"
                          title="Share profile"
                          aria-label="Share profile"
                          data-testid="popover-share-qr-btn"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </Button>
                      }
                    />
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-xs"
                    asChild
                    onClick={() => setOpen(false)}
                  >
                    <Link href={`/${user?.username || ''}`}>Profile</Link>
                  </Button>
                </>
              ) : (
                <div className="flex items-center gap-2 w-full">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 h-8 text-xs"
                    asChild
                    onClick={() => setOpen(false)}
                  >
                    <Link href={`/${user?.username || ''}`}>View Profile</Link>
                  </Button>
                  {user && (
                    <ProfileQrDialog
                      profile={{
                        userId,
                        username: user.username,
                        name: user.name,
                        avatarUrl: user.avatarUrl,
                        verified: user.verified,
                        verificationCategory: user.verificationCategory,
                        isPrivate: user.isPrivate,
                      }}
                      trigger={
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-8 w-8 shrink-0"
                          title="Share profile"
                          aria-label="Share profile"
                          data-testid="popover-share-qr-btn"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </Button>
                      }
                    />
                  )}
                </div>
              )}
            </div>

            {spaceContext && (spaceContext.canManageNicknames || (spaceContext.canKick && !isSelf)) && (
              <div className="flex items-center gap-2 pt-2 border-t">
                {spaceContext.canManageNicknames && spaceContext.onUpdateNickname && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1 h-7 text-xs"
                    onClick={() => {
                      const next = window.prompt(
                        'Set nickname (leave empty to reset):',
                        spaceContext.nickname || ''
                      );
                      if (next === null) return;
                      spaceContext.onUpdateNickname?.(userId, next.trim() || null);
                    }}
                  >
                    Nickname
                  </Button>
                )}
                {spaceContext.canKick && !isSelf && spaceContext.onKick && (
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs px-2.5"
                    onClick={() => {
                      setOpen(false);
                      spaceContext.onKick?.(userId);
                    }}
                  >
                    Kick
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
