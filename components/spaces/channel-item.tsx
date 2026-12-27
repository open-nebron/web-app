'use client';

import React, { useMemo, useState } from 'react';
import {
  BellOff,
  GripVertical,
  Hash,
  Megaphone,
  MessageSquareText,
  MicOff,
  ScreenShare,
  Settings,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { MuteDuration, SpaceChannel } from '@/lib/spaces-api';
import { useQueryClient } from '@tanstack/react-query';
import { prefetchMessages } from '@/lib/message-prefetch';
import { useRouter } from 'next/navigation';
import { useVoiceState } from '@/hooks/useSpaces';
import { useSpacesStore } from '@/lib/spaces-store';
import { useUser } from '@/hooks/use-user';
import { UserPopover } from '@/components/users/user-popover';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MuteDurationPopover } from './mute-duration-popover';
import { ChannelIcon } from './channel-icon';
import { cn, normalizeStorageUrl } from '@/lib/utils';

function VoiceParticipantMiniRow({
  userId,
  name,
  username,
  avatarUrl,
  isSpeaking,
  isMuted,
  isDeafened,
  isCameraEnabled,
  isScreenShareEnabled,
  serverMuted,
  serverDeafened,
}: {
  userId: string;
  name?: string | null;
  username?: string;
  avatarUrl?: string | null;
  isSpeaking: boolean;
  isMuted: boolean;
  isDeafened?: boolean;
  isCameraEnabled?: boolean;
  isScreenShareEnabled?: boolean;
  serverMuted?: boolean;
  serverDeafened?: boolean;
}) {
  const isBot = userId.startsWith('bot:');
  const { data: user } = useUser(isBot || name || username ? undefined : userId);
  const label = name || user?.name || username || user?.username || userId.slice(0, 8);
  const resolvedAvatar = avatarUrl ?? user?.avatarUrl;
  const initial = (label[0] || 'U').toUpperCase();

  return (
    <UserPopover
      userId={userId}
      botProfile={
        isBot
          ? {
              botId: userId.slice(4),
              name: label,
              avatarUrl: resolvedAvatar ?? null,
            }
          : undefined
      }
    >
      <button
        type="button"
        className="w-full flex items-center gap-2 pl-6 pr-2 py-0.5 text-xs text-muted-foreground hover:bg-accent/40 rounded text-left"
      >
        <Avatar
          className={cn(
            'w-4 h-4 border transition-all shrink-0',
            isSpeaking
              ? 'border-emerald-500 ring-1 ring-emerald-500 animate-pulse'
              : 'border-border/60'
          )}
        >
          {resolvedAvatar && <AvatarImage src={normalizeStorageUrl(resolvedAvatar)} alt={label} />}
          <AvatarFallback className="text-[8px]">{initial}</AvatarFallback>
        </Avatar>
        <span className={cn('truncate flex-1', isSpeaking && 'text-foreground font-medium')}>
          {label}
        </span>
        {isScreenShareEnabled && (
          <ScreenShare className="w-3 h-3 text-emerald-500 shrink-0" aria-label="Sharing screen" />
        )}
        {isCameraEnabled && (
          <Video className="w-3 h-3 text-sky-500 shrink-0" aria-label="Camera on" />
        )}
        {(serverDeafened || isDeafened) && (
          <VolumeX className="w-3 h-3 text-destructive shrink-0" aria-label="Deafened" />
        )}
        {(serverMuted || isMuted) && (
          <MicOff className="w-3 h-3 text-destructive/80 shrink-0" aria-label="Muted" />
        )}
      </button>
    </UserPopover>
  );
}

interface ChannelItemProps {
  channel: SpaceChannel;
  isActive: boolean;
  canManage: boolean;
  draggable?: boolean;
  unreadCount?: number;
  mentionCount?: number;
  isMuted?: boolean;
  onSelect: (channel: SpaceChannel) => void;
  onOpenSettings: (channel: SpaceChannel) => void;
  onMuteChannel?: (channelId: string, duration: MuteDuration) => void;
}

export function ChannelItem({
  channel,
  isActive,
  canManage,
  draggable = false,
  unreadCount = 0,
  mentionCount = 0,
  isMuted = false,
  onSelect,
  onOpenSettings,
  onMuteChannel,
}: ChannelItemProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeVoice = useSpacesStore((s) => s.activeVoice);
  const liveParticipants = useSpacesStore((s) => s.participantsByChannel[channel.id]);
  const { data: remoteVoiceState } = useVoiceState(
    channel.spaceId,
    channel.id,
    channel.kind === 'voice'
  );
  const isVoiceConnectedHere = activeVoice?.channelId === channel.id;
  const [muteMenuOpen, setMuteMenuOpen] = useState(false);

  const handlePrefetchChannel = () => {
    if (isActive || !channel.conversationId || channel.kind === 'voice') return;
    router.prefetch(`/spaces/${channel.spaceId}/channels/${channel.id}`);
    prefetchMessages(queryClient, channel.conversationId);
  };

  const mergedParticipants = useMemo(() => {
    if (channel.kind !== 'voice') return [];
    const byId = new Map<
      string,
      {
        userId: string;
        name?: string | null;
        username?: string;
        avatarUrl?: string | null;
        isSpeaking: boolean;
        isMuted: boolean;
        isDeafened?: boolean;
        isCameraEnabled?: boolean;
        isScreenShareEnabled?: boolean;
        serverMuted?: boolean;
        serverDeafened?: boolean;
      }
    >();
    for (const p of remoteVoiceState?.participants || []) {
      byId.set(p.userId, {
        userId: p.userId,
        name: p.name,
        username: p.username,
        avatarUrl: p.avatarUrl,
        isSpeaking: p.speaking,
        isMuted: p.muted,
        isDeafened: p.deafened,
        serverMuted: p.serverMuted,
        serverDeafened: p.serverDeafened,
      });
    }
    if (isVoiceConnectedHere) {
      for (const lp of liveParticipants ?? []) {
        const prev = byId.get(lp.identity);
        byId.set(lp.identity, {
          userId: lp.identity,
          name: prev?.name,
          username: prev?.username,
          avatarUrl: prev?.avatarUrl,
          isSpeaking: lp.isSpeaking,
          isMuted: lp.isMuted,
          isDeafened: lp.isDeafened ?? prev?.isDeafened,
          isCameraEnabled: lp.isCameraEnabled,
          isScreenShareEnabled: lp.isScreenShareEnabled,
          serverMuted: prev?.serverMuted,
          serverDeafened: prev?.serverDeafened,
        });
      }
    }
    return Array.from(byId.values());
  }, [channel.kind, remoteVoiceState?.participants, liveParticipants, isVoiceConnectedHere]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `ch:${channel.id}`,
    data: { type: 'channel', channelId: channel.id, categoryId: channel.categoryId || 'uncategorized' },
    disabled: !draggable,
  });

  const sortableStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={sortableStyle}>
      <MuteDurationPopover
        open={muteMenuOpen}
        onOpenChange={setMuteMenuOpen}
        title={`Mute #${channel.name}`}
        unmuteLabel="Unmute Channel"
        disabled={!onMuteChannel}
        onSelectDuration={(duration) => onMuteChannel?.(channel.id, duration)}
      >
        <div
          onContextMenu={(e) => {
            if (!onMuteChannel) return;
            e.preventDefault();
            setMuteMenuOpen(true);
          }}
          className={cn(
            'group relative flex items-center justify-between px-2 py-1.5 rounded-xl border text-sm transition-colors cursor-pointer',
            isActive || isVoiceConnectedHere
              ? 'bg-foreground/[0.09] border-transparent text-foreground font-semibold before:absolute before:left-0 before:w-[3px] before:h-4 before:rounded-full before:bg-foreground'
              : unreadCount > 0 || mentionCount > 0
              ? 'bg-transparent border-transparent text-foreground font-semibold hover:bg-foreground/5'
              : isMuted
              ? 'bg-transparent border-transparent text-muted-foreground/60 hover:bg-zinc-100 dark:hover:bg-[#1a1a1c]/60 hover:text-muted-foreground'
              : 'bg-transparent border-transparent text-muted-foreground hover:bg-foreground/5 hover:text-foreground'
          )}
        >
          <div className="flex items-center gap-1 min-w-0 flex-1">
            {draggable && (
              <button
                type="button"
                {...attributes}
                {...listeners}
                aria-label={`Reorder ${channel.name}`}
                onClick={(e) => e.stopPropagation()}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-grab active:cursor-grabbing text-muted-foreground/60 hover:text-foreground -ml-1 shrink-0"
              >
                <GripVertical className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onMouseEnter={handlePrefetchChannel}
              onFocus={handlePrefetchChannel}
              onClick={() => onSelect(channel)}
              data-testid={`channel-item-${channel.name}`}
              className="flex items-center gap-2 min-w-0 flex-1 text-left"
            >
              <span className={cn(
                'grid place-items-center size-7 shrink-0 rounded-lg',
                isActive ? 'bg-foreground text-background' : 'bg-foreground/5',
                isVoiceConnectedHere && 'bg-emerald-500/10 text-emerald-500'
              )}>
                <ChannelIcon
                  icon={channel.icon}
                  iconColor={channel.iconColor}
                  kind={channel.kind}
                  isVoiceActive={isVoiceConnectedHere}
                  className={cn('size-3.5', isActive && 'text-inherit')}
                />
              </span>
              <span className="truncate">{channel.name}</span>
              {isMuted && (
                <BellOff className="w-3 h-3 shrink-0 text-muted-foreground/70" aria-label="Muted" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {mentionCount > 0 ? (
              <span
                data-testid={`channel-mention-${channel.name}`}
                className="min-w-[16px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center"
              >
                {mentionCount > 99 ? '99+' : mentionCount}
              </span>
            ) : unreadCount > 0 ? (
              <span
                data-testid={`channel-unread-${channel.name}`}
                className="min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}

            {channel.kind === 'voice' && mergedParticipants.length > 0 && (
              <span className="text-[10px] text-emerald-600 font-medium px-1">
                {mergedParticipants.length}
              </span>
            )}

            {canManage && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSettings(channel);
                }}
                aria-label={`Channel settings for ${channel.name}`}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded hover:bg-background/60 text-muted-foreground hover:text-foreground transition-opacity"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </MuteDurationPopover>

      {/* Show connected voice participants cleanly beneath voice channel (up to 4 + overflow) */}
      {channel.kind === 'voice' && mergedParticipants.length > 0 && (
        <div className="space-y-0.5 py-0.5" data-testid={`voice-participants-list-${channel.name}`}>
          {mergedParticipants.slice(0, 4).map((p) => (
            <VoiceParticipantMiniRow
              key={p.userId}
              userId={p.userId}
              name={p.name}
              username={p.username}
              avatarUrl={p.avatarUrl}
              isSpeaking={p.isSpeaking}
              isMuted={p.isMuted}
              isDeafened={p.isDeafened}
              isCameraEnabled={p.isCameraEnabled}
              isScreenShareEnabled={p.isScreenShareEnabled}
              serverMuted={p.serverMuted}
              serverDeafened={p.serverDeafened}
            />
          ))}
          {mergedParticipants.length > 4 && (
            <div className="pl-7 pr-2 py-0.5 text-[10px] text-muted-foreground">
              +{mergedParticipants.length - 4} more
            </div>
          )}
        </div>
      )}
    </div>
  );
}
