'use client';
import { useLayoutChoice } from '@/components/call/room-settings';
import Link from 'next/link';

import { ListenerControls } from '@/components/call/personal-audio';

import React, { useEffect, useRef, useState } from 'react';
import { RoomEvent, Track, type Participant, type TrackPublication } from 'livekit-client';
import { soundEffects } from '@/lib/sound-effects';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MoreVertical,
  PhoneOff,
  Pin,
  PinOff,
  ScreenShare,
  ShieldAlert,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { spacesApi, type SpaceChannel, type SpaceVoiceParticipant } from '@/lib/spaces-api';
import { useModerateVoiceParticipant, useVoiceState } from '@/hooks/useSpaces';
import { getDesktopWorkspaceHeightClass, useSpacesStore } from '@/lib/spaces-store';
import { useUser } from '@/hooks/use-user';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import {
  getActiveSpaceVoiceRoom,
  leaveSpaceVoice,
  toggleSpaceVoiceCamera,
  toggleSpaceVoiceDeafen,
  toggleSpaceVoiceMic,
  toggleSpaceVoiceScreenShare,
} from './voice-channel-panel';

function AttachedMediaTrack({
  publication,
  muted = false,
  className,
}: {
  publication?: TrackPublication;
  muted?: boolean;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const track = publication?.track;

  useEffect(() => {
    const el = videoRef.current;
    if (!track || !el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={cn('w-full h-full object-cover', className)}
    />
  );
}

function StageParticipantCard({
  participant,
  isSpeaking,
  remoteState,
  localMuted,
  localDeafened,
  canModerate,
  onModerate,
  isPinned,
  onTogglePin,
  className,
}: {
  participant: Participant;
  isSpeaking: boolean;
  remoteState?: SpaceVoiceParticipant;
  localMuted?: boolean;
  localDeafened?: boolean;
  canModerate?: boolean;
  onModerate?: (userId: string, patch: { serverMuted?: boolean; serverDeafened?: boolean }) => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
  className?: string;
}) {
  const isBotParticipant =
    participant.identity.startsWith('bot:') ||
    Boolean(remoteState?.userId?.startsWith('bot:'));
  const { data: user } = useUser(
    isBotParticipant || remoteState?.name || remoteState?.username
      ? undefined
      : participant.identity
  );
  const displayName =
    remoteState?.name ||
    user?.name ||
    remoteState?.username ||
    user?.username ||
    participant.identity.slice(0, 8);
  const resolvedAvatar = remoteState?.avatarUrl || user?.avatarUrl;
  const initial = (displayName[0] || 'U').toUpperCase();

  const camPub = participant.getTrackPublication(Track.Source.Camera);
  const screenPub = participant.getTrackPublication(Track.Source.ScreenShare);
  const micPub = participant.getTrackPublication(Track.Source.Microphone);

  const hasVideo = Boolean(camPub?.track && !camPub.isMuted);
  const hasScreen = Boolean(screenPub?.track && !screenPub.isMuted);
  const isMicMuted =
    Boolean(remoteState?.serverMuted) ||
    (participant.isLocal && localMuted !== undefined ? localMuted : !micPub || micPub.isMuted);
  const isUserDeafened =
    Boolean(remoteState?.serverDeafened) ||
    (participant.isLocal && localDeafened !== undefined ? localDeafened : Boolean(remoteState?.deafened));

  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [ctxMenu]);

  return (
    <div
      data-testid={`voice-participant-${participant.identity}`}
      onContextMenu={(e) => {
        e.preventDefault();
        setCtxMenu({ x: e.clientX, y: e.clientY });
      }}
      className={cn(
        'relative flex flex-col items-center justify-center rounded-2xl border bg-foreground/5 aspect-video min-h-[160px] overflow-hidden transition-colors group',
        isSpeaking
          ? 'border-emerald-500 ring-2 ring-emerald-500/70 shadow-lg'
          : 'border-border/70',
        className
      )}
    >
      {!participant.isLocal && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20">
          <ListenerControls identity={participant.identity} name={displayName} />
        </div>
      )}
      {onTogglePin && (
        <Button
          type="button"
          size="icon"
          variant="secondary"
          onClick={onTogglePin}
          className={cn(
            'absolute top-2 left-2 z-20 h-7 w-7 rounded-full transition-opacity',
            isPinned ? 'opacity-100 bg-primary text-primary-foreground' : 'opacity-0 group-hover:opacity-90'
          )}
          aria-label={isPinned ? 'Unpin from spotlight' : 'Spotlight participant'}
          title={isPinned ? 'Unpin' : 'Spotlight'}
        >
          {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
        </Button>
      )}
      {canModerate && !participant.isLocal && onModerate && (
        <div className="absolute top-2 right-2 z-20">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="h-7 w-7 rounded-full opacity-90 hover:opacity-100"
                aria-label={`Moderate ${displayName}`}
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem
                onClick={() =>
                  onModerate(participant.identity, { serverMuted: !remoteState?.serverMuted })
                }
              >
                <MicOff className="w-3.5 h-3.5 mr-2" />
                <span>{remoteState?.serverMuted ? 'Remove Server Mute' : 'Server Mute'}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() =>
                  onModerate(participant.identity, {
                    serverDeafened: !remoteState?.serverDeafened,
                  })
                }
              >
                <VolumeX className="w-3.5 h-3.5 mr-2" />
                <span>
                  {remoteState?.serverDeafened ? 'Remove Server Deafen' : 'Server Deafen'}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {hasScreen ? (
        <AttachedMediaTrack
          publication={screenPub}
          muted={participant.isLocal}
          className="object-contain bg-black"
        />
      ) : hasVideo ? (
        <AttachedMediaTrack publication={camPub} muted={participant.isLocal} />
      ) : (
        <Avatar
          className={cn(
            'w-16 h-16 border-2',
            isSpeaking ? 'border-emerald-500' : 'border-border/60'
          )}
        >
          {resolvedAvatar && (
            <AvatarImage src={normalizeStorageUrl(resolvedAvatar)} alt={displayName} />
          )}
          <AvatarFallback className="text-lg font-bold">{initial}</AvatarFallback>
        </Avatar>
      )}

      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-background/80 backdrop-blur-sm text-xs">
        <span className="font-medium truncate">
          {displayName}
          {participant.isLocal ? ' (You)' : ''}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {isUserDeafened && (
            <VolumeX className="w-3.5 h-3.5 text-destructive" aria-label="Deafened" />
          )}
          {isMicMuted ? (
            <MicOff className="w-3.5 h-3.5 text-destructive shrink-0" />
          ) : (
            <Mic className={cn('w-3.5 h-3.5 shrink-0', isSpeaking ? 'text-emerald-500' : 'text-foreground')} />
          )}
        </div>
      </div>

      {ctxMenu && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          className="fixed z-[80] w-48 rounded-xl border bg-popover p-1.5 shadow-xl text-sm text-popover-foreground"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="px-2.5 py-1 text-xs font-semibold text-muted-foreground truncate">
            {displayName}
          </p>
          {onTogglePin && (
            <button
              type="button"
              onClick={() => {
                onTogglePin();
                setCtxMenu(null);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent text-xs font-medium"
            >
              {isPinned ? 'Unpin from spotlight' : 'Pin / Spotlight'}
            </button>
          )}
          {!participant.isLocal && (
            <>
              <ListenerControls identity={participant.identity} name={displayName} menu />
              <Link
                href={`/users/${participant.identity}`}
                className="block w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent text-xs font-medium"
                onClick={() => setCtxMenu(null)}
              >
                View Profile
              </Link>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(participant.identity);
                  toast({ title: 'User ID copied' });
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent text-xs font-medium"
              >
                Copy User ID
              </button>
            </>
          )}
          {canModerate && !participant.isLocal && onModerate && (
            <>
              <div className="my-1 h-px bg-border" />
              <button
                type="button"
                onClick={() => {
                  onModerate(participant.identity, { serverMuted: !remoteState?.serverMuted });
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent text-xs font-medium text-destructive"
              >
                {remoteState?.serverMuted ? 'Remove Server Mute' : 'Server Mute'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onModerate(participant.identity, { serverDeafened: !remoteState?.serverDeafened });
                  setCtxMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent text-xs font-medium text-destructive"
              >
                {remoteState?.serverDeafened ? 'Remove Server Deafen' : 'Server Deafen'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface VoiceStageProps {
  spaceId: string;
  spaceName: string;
  channel: SpaceChannel;
  canConnect: boolean;
  canSpeakPerm: boolean;
  canVideoPerm: boolean;
  canMuteMembersPerm?: boolean;
  canDeafenMembersPerm?: boolean;
}

export function VoiceStage({
  spaceId,
  spaceName,
  channel,
  canConnect,
  canSpeakPerm,
  canVideoPerm,
  canMuteMembersPerm = false,
  canDeafenMembersPerm = false,
}: VoiceStageProps) {
  const activeVoice = useSpacesStore((s) => s.activeVoice);
  const voiceConnectionState = useSpacesStore((s) => s.voiceConnectionState);
  const isMuted = useSpacesStore((s) => s.isMuted);
  const isDeafened = useSpacesStore((s) => s.isDeafened);
  const localSpeaking = useSpacesStore((s) => s.localSpeaking);
  const serverMuted = useSpacesStore((s) => s.serverMuted);
  const serverDeafened = useSpacesStore((s) => s.serverDeafened);
  const videoLimitReached = useSpacesStore((s) => s.videoLimitReached);
  const isCameraEnabled = useSpacesStore((s) => s.isCameraEnabled);
  const isScreenShareEnabled = useSpacesStore((s) => s.isScreenShareEnabled);
  const participantsSummary = useSpacesStore(
    (s) => s.participantsByChannel[channel.id] || []
  );
  const setActiveVoice = useSpacesStore((s) => s.setActiveVoice);
  const setDeafened = useSpacesStore((s) => s.setDeafened);
  const columns = useLayoutChoice(s => s.columns);
  const dockEdge = useSpacesStore((s) => s.dockEdge);

  const { data: voiceStateData } = useVoiceState(spaceId, channel.id, true);
  const moderateMutation = useModerateVoiceParticipant(spaceId, channel.id);

  const handleModerate = async (
    targetUserId: string,
    patch: { serverMuted?: boolean; serverDeafened?: boolean }
  ) => {
    try {
      await moderateMutation.mutateAsync({ userId: targetUserId, ...patch });
      toast({ title: 'Updated participant voice state' });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Moderation failed',
        description: err instanceof Error ? err.message : 'Could not update participant',
      });
    }
  };

  const [isJoining, setIsJoining] = useState(false);
  const [showParticipantsDrawer, setShowParticipantsDrawer] = useState(false);
  const [pinnedIdentity, setPinnedIdentity] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [, setTick] = useState(0);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (stageContainerRef.current?.requestFullscreen) {
        await stageContainerRef.current.requestFullscreen();
      }
    } catch {
      // ignore fullscreen errors
    }
  };

  const isConnectedToThisChannel = activeVoice?.channelId === channel.id;
  const room = isConnectedToThisChannel ? getActiveSpaceVoiceRoom() : null;

  useEffect(() => {
    if (!room) return;
    const refresh = () => setTick((t) => t + 1);
    const onParticipantJoined = () => {
      soundEffects.play('vc_join');
      refresh();
    };
    const onParticipantLeft = () => {
      soundEffects.play('vc_leave');
      refresh();
    };
    room.on(RoomEvent.ParticipantConnected, onParticipantJoined);
    room.on(RoomEvent.ParticipantDisconnected, onParticipantLeft);
    room.on(RoomEvent.TrackSubscribed, refresh);
    room.on(RoomEvent.TrackUnsubscribed, refresh);
    room.on(RoomEvent.TrackMuted, refresh);
    room.on(RoomEvent.TrackUnmuted, refresh);
    room.on(RoomEvent.LocalTrackPublished, refresh);
    room.on(RoomEvent.LocalTrackUnpublished, refresh);
    room.on(RoomEvent.ActiveSpeakersChanged, refresh);
    return () => {
      room.off(RoomEvent.ParticipantConnected, onParticipantJoined);
      room.off(RoomEvent.ParticipantDisconnected, onParticipantLeft);
      room.off(RoomEvent.TrackSubscribed, refresh);
      room.off(RoomEvent.TrackUnsubscribed, refresh);
      room.off(RoomEvent.TrackMuted, refresh);
      room.off(RoomEvent.TrackUnmuted, refresh);
      room.off(RoomEvent.LocalTrackPublished, refresh);
      room.off(RoomEvent.LocalTrackUnpublished, refresh);
      room.off(RoomEvent.ActiveSpeakersChanged, refresh);
    };
  }, [room]);

  const handleJoinVoice = async () => {
    if (!canConnect) {
      toast({
        variant: 'destructive',
        title: 'Cannot connect',
        description: 'Missing CONNECT permission for this voice channel.',
      });
      return;
    }

    try {
      setIsJoining(true);
      const res = await spacesApi.joinVoiceChannel(spaceId, channel.id);
      setActiveVoice({
        spaceId,
        spaceName,
        channelId: channel.id,
        channelName: channel.name,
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
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Failed to join voice',
        description: err instanceof Error ? err.message : 'Unable to connect',
      });
    } finally {
      setIsJoining(false);
    }
  };

  const liveParticipants: Participant[] = room
    ? [room.localParticipant, ...Array.from(room.remoteParticipants.values())]
    : [];
  const speakingIdentities = new Set(room?.activeSpeakers.map((p) => p.identity) || []);
  const localCamPub = room?.localParticipant.getTrackPublication(Track.Source.Camera);
  const remoteMap = new Map(
    (voiceStateData?.participants || []).map((p) => [p.userId, p])
  );
  const activeVideoStreamCount = (voiceStateData?.participants || []).filter((p) => p.video).length;
  const effectiveVideoLimitReached = videoLimitReached || activeVideoStreamCount >= 25;
  const canModerateMembers = canMuteMembersPerm || canDeafenMembersPerm;

  return (
    <div
      ref={stageContainerRef}
      className={cn(
        'flex flex-col h-[calc(100dvh-7rem)] bg-background',
        getDesktopWorkspaceHeightClass(dockEdge, 'screen')
      )}
    >
      {/* Header */}
      <header className="h-14 border-b px-5 flex items-center justify-between shrink-0 bg-card/40">
        <div className="flex items-center gap-2.5 min-w-0">
          <Volume2 className="w-5 h-5 text-emerald-500 shrink-0" />
          <h1 className="font-bold text-base truncate">{channel.name}</h1>
          {isConnectedToThisChannel && (
            <Badge
              variant="secondary"
              className="text-[11px] bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
              data-testid="voice-stage-status-badge"
            >
              {voiceConnectionState === 'connected' ? 'Connected' : 'Connecting'}
            </Badge>
          )}
          {effectiveVideoLimitReached && (
            <Badge variant="outline" className="text-[10px] gap-1 text-amber-600 border-amber-500/40">
              <ShieldAlert className="w-3 h-3" /> Video Limit (25) · Audio Only
            </Badge>
          )}
        </div>

        <Button
          type="button"
          variant={showParticipantsDrawer ? 'secondary' : 'outline'}
          size="sm"
          className="h-8 gap-1.5 text-xs"
          onClick={() => setShowParticipantsDrawer((v) => !v)}
        >
          <Users className="w-3.5 h-3.5" />
          <span>
            {Math.max(liveParticipants.length, participantsSummary.length, voiceStateData?.count ?? 0)} connected
          </span>
        </Button>
      </header>

      {/* Main Stage */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col items-center justify-center p-6 relative overflow-y-auto">
          {!isConnectedToThisChannel ? (
            <div className="max-w-md text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                <Volume2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-bold">{channel.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {canConnect
                    ? 'Join voice to talk, stream video, or share your screen with space members.'
                    : 'You do not have permission to connect to this voice channel.'}
                </p>
              </div>
              <Button
                type="button"
                size="lg"
                disabled={!canConnect || isJoining}
                onClick={handleJoinVoice}
                data-testid="join-voice-channel-btn"
              >
                {isJoining ? 'Joining Voice...' : 'Join Voice'}
              </Button>
            </div>
          ) : liveParticipants.length > 0 ? (() => {
            const screenSharers = liveParticipants.filter((p) => {
              const sp = p.getTrackPublication(Track.Source.ScreenShare);
              return Boolean(sp?.track && !sp.isMuted);
            });
            const spotlightParticipant =
              liveParticipants.find((p) => p.identity === pinnedIdentity) ??
              (screenSharers.length > 0 ? screenSharers[0] : null);
            const others = spotlightParticipant
              ? liveParticipants.filter((p) => p.identity !== spotlightParticipant.identity)
              : [];

            if (spotlightParticipant) {
              return (
                <div className="w-full h-full flex flex-col gap-3 min-h-0">
                  <div className="relative flex-1 min-h-[300px] w-full flex items-center justify-center">
                    <StageParticipantCard
                      key={spotlightParticipant.identity}
                      participant={spotlightParticipant}
                      isSpeaking={
                        spotlightParticipant.isLocal
                          ? localSpeaking || speakingIdentities.has(spotlightParticipant.identity)
                          : speakingIdentities.has(spotlightParticipant.identity)
                      }
                      remoteState={remoteMap.get(spotlightParticipant.identity)}
                      localMuted={spotlightParticipant.isLocal ? isMuted : undefined}
                      localDeafened={spotlightParticipant.isLocal ? isDeafened : undefined}
                      canModerate={canModerateMembers}
                      onModerate={handleModerate}
                      isPinned={pinnedIdentity === spotlightParticipant.identity}
                      onTogglePin={() =>
                        setPinnedIdentity((prev) =>
                          prev === spotlightParticipant.identity ? null : spotlightParticipant.identity
                        )
                      }
                      className="w-full h-full aspect-auto min-h-[300px]"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      onClick={toggleFullscreen}
                      className="absolute top-3 right-12 z-20 h-8 w-8 rounded-full opacity-90 hover:opacity-100"
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                    >
                      {isFullscreen ? (
                        <Minimize2 className="w-4 h-4" />
                      ) : (
                        <Maximize2 className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                  {others.length > 0 && (
                    <div className="flex items-center justify-center gap-3 overflow-x-auto pb-1 shrink-0">
                      {others.map((p) => (
                        <StageParticipantCard
                          key={p.identity}
                          participant={p}
                          isSpeaking={
                            p.isLocal
                              ? localSpeaking || speakingIdentities.has(p.identity)
                              : speakingIdentities.has(p.identity)
                          }
                          remoteState={remoteMap.get(p.identity)}
                          localMuted={p.isLocal ? isMuted : undefined}
                          localDeafened={p.isLocal ? isDeafened : undefined}
                          canModerate={canModerateMembers}
                          onModerate={handleModerate}
                          isPinned={pinnedIdentity === p.identity}
                          onTogglePin={() =>
                            setPinnedIdentity((prev) =>
                              prev === p.identity ? null : p.identity
                            )
                          }
                          className="w-52 min-h-[116px] shrink-0"
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            const gridClass =
              liveParticipants.length === 1
                ? 'max-w-5xl grid-cols-1'
                : liveParticipants.length <= 4
                  ? 'max-w-6xl grid-cols-1 md:grid-cols-2'
                  : 'max-w-7xl grid-cols-2 lg:grid-cols-3';

            return (
              <div className={cn('w-full grid gap-4', !columns && gridClass)} style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` } : undefined}>
                {liveParticipants.map((p) => (
                  <StageParticipantCard
                    key={p.identity}
                    participant={p}
                    isSpeaking={
                      p.isLocal
                        ? localSpeaking || speakingIdentities.has(p.identity)
                        : speakingIdentities.has(p.identity)
                    }
                    remoteState={remoteMap.get(p.identity)}
                    localMuted={p.isLocal ? isMuted : undefined}
                    localDeafened={p.isLocal ? isDeafened : undefined}
                    canModerate={canModerateMembers}
                    onModerate={handleModerate}
                    isPinned={pinnedIdentity === p.identity}
                    onTogglePin={() =>
                      setPinnedIdentity((prev) => (prev === p.identity ? null : p.identity))
                    }
                    className="min-h-[220px]"
                  />
                ))}
              </div>
            );
          })() : (
            <div className="text-sm text-muted-foreground">Connecting to LiveKit room...</div>
          )}

          {/* Self-view PiP when local camera enabled */}
          {isConnectedToThisChannel && isCameraEnabled && localCamPub?.track && (
            <div
              data-testid="voice-self-pip"
              className="fixed bottom-24 right-6 w-44 aspect-video rounded-xl overflow-hidden border-2 border-primary shadow-xl bg-black z-30"
            >
              <AttachedMediaTrack publication={localCamPub} muted={true} />
            </div>
          )}
        </div>

        {/* Optional Participants Drawer */}
        {showParticipantsDrawer && (
          <aside className="w-64 border-l bg-card/50 p-3 overflow-y-auto shrink-0 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
              Participants ({Math.max(liveParticipants.length, voiceStateData?.count ?? 0)})
            </p>
            {liveParticipants.map((p) => {
              const rs = remoteMap.get(p.identity);
              const label = rs?.name || rs?.username || p.identity.slice(0, 12);
              return (
                <div
                  key={p.identity}
                  className="flex items-center justify-between gap-2 text-xs px-2 py-1.5 rounded border bg-background"
                >
                  <span className="truncate">
                    {label}
                    {p.isLocal ? ' (You)' : ''}
                  </span>
                  {canModerateMembers && !p.isLocal && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="icon"
                        variant={rs?.serverMuted ? 'destructive' : 'ghost'}
                        className="h-6 w-6"
                        aria-label={rs?.serverMuted ? 'Remove server mute' : 'Server mute'}
                        title={rs?.serverMuted ? 'Remove server mute' : 'Server mute'}
                        onClick={() =>
                          handleModerate(p.identity, { serverMuted: !rs?.serverMuted })
                        }
                      >
                        <MicOff className="w-3 h-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant={rs?.serverDeafened ? 'destructive' : 'ghost'}
                        className="h-6 w-6"
                        aria-label={rs?.serverDeafened ? 'Remove server deafen' : 'Server deafen'}
                        title={rs?.serverDeafened ? 'Remove server deafen' : 'Server deafen'}
                        onClick={() =>
                          handleModerate(p.identity, { serverDeafened: !rs?.serverDeafened })
                        }
                      >
                        <VolumeX className="w-3 h-3" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </aside>
        )}
      </div>

      {/* Controls Bar */}
      {isConnectedToThisChannel && (
        <div className="py-3 px-2 bg-background border-t flex flex-wrap items-center justify-center gap-2 shrink-0 z-20">
          <ListenerControls room={room} />
          <Button
            type="button"
            variant={isMuted || serverMuted ? 'destructive' : 'outline'}
            size="icon"
            disabled={!canSpeakPerm || serverMuted}
            onClick={() => toggleSpaceVoiceMic()}
            className="w-11 h-11 rounded-full"
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={serverMuted ? 'Server muted by moderator' : isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted || serverMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </Button>

          <Button
            type="button"
            variant={isDeafened || serverDeafened ? 'destructive' : 'outline'}
            size="icon"
            disabled={serverDeafened}
            onClick={() => void toggleSpaceVoiceDeafen()}
            className="w-11 h-11 rounded-full"
            aria-label={isDeafened ? 'Undeafen audio' : 'Deafen audio'}
            title={serverDeafened ? 'Server deafened by moderator' : isDeafened ? 'Undeafen' : 'Deafen'}
          >
            {isDeafened || serverDeafened ? (
              <VolumeX className="w-5 h-5" />
            ) : (
              <Volume2 className="w-5 h-5" />
            )}
          </Button>

          <Button
            type="button"
            variant={isCameraEnabled ? 'default' : 'outline'}
            size="icon"
            disabled={!canVideoPerm || (!isCameraEnabled && effectiveVideoLimitReached)}
            onClick={() => toggleSpaceVoiceCamera()}
            className="w-11 h-11 rounded-full"
            aria-label={isCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
            title={
              !isCameraEnabled && effectiveVideoLimitReached
                ? '25 video participant limit reached'
                : isCameraEnabled
                ? 'Turn off camera'
                : 'Turn on camera'
            }
          >
            {isCameraEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </Button>

          <Button
            type="button"
            variant={isScreenShareEnabled ? 'default' : 'outline'}
            size="icon"
            disabled={!canVideoPerm}
            onClick={() => toggleSpaceVoiceScreenShare()}
            className="w-11 h-11 rounded-full"
            aria-label={isScreenShareEnabled ? 'Stop screen share' : 'Share screen'}
          >
            <ScreenShare className="w-5 h-5" />
          </Button>

          <Button
            type="button"
            variant={isFullscreen ? 'default' : 'outline'}
            size="icon"
            onClick={toggleFullscreen}
            className="w-11 h-11 rounded-full"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </Button>

          <Button
            type="button"
            variant="destructive"
            onClick={leaveSpaceVoice}
            className="h-11 px-5 rounded-full gap-2"
            data-testid="leave-voice-channel-btn"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Disconnect</span>
          </Button>
        </div>
      )}
    </div>
  );
}
