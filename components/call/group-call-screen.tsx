'use client';
import { saveMute } from '@/lib/voice-preferences';
import { useLayoutChoice } from './room-settings';
import { recoverSession } from '@/lib/call-retry';

import { PersonalAudio, ListenerControls } from '@/components/call/personal-audio';

import React, { useState, useEffect, useRef } from 'react';
import '@livekit/components-styles';
import {
  LiveKitRoom,
  StartAudio,
  useConnectionState,
  useParticipants,
  useSpeakingParticipants,
  useLocalParticipant,
  useRoomContext,
  useTracks,
  ParticipantContext,
  ConnectionQualityIndicator,
  VideoTrack,
} from '@livekit/components-react';
import type { TrackReference } from '@livekit/components-react';
import { ConnectionState, DisconnectReason, Track } from 'livekit-client';
import { useCallStore } from '@/lib/call-store';
import { useAuthStore } from '@/lib/auth-store';
import { voiceApi } from '@/lib/voice-api';
import { soundEffects } from '@/lib/sound-effects';
import { resolveLivekitPublicUrl } from '@/lib/live-api';
import { useUser } from '@/hooks/use-user';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  Volume2,
  VolumeX,
  PhoneOff,
  Users,
  Shield,
  Loader2,
  Monitor,
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import type { Participant } from 'livekit-client';
import {
  enableScreenShareSafely,
  ensureCallVideoPermissions,
} from './call-controls';

export interface GroupCallScreenProps {
  callId: string;
  roomName: string;
  livekitUrl: string;
  token: string;
  hostId?: string;
  conversationId?: string;
  startedAt: string;
  connectedAt?: string;
  mode?: 'audio' | 'video';
}

function GroupCallMediaInitializer({ mode }: { mode: 'audio' | 'video' }) {
  const connectionState = useConnectionState();
  const room = useRoomContext();
  const setMuted = useCallStore((s) => s.setMuted);
  const micInitRef = useRef(false);
  const camInitRef = useRef(false);
  // Capture initial join mode once so screen-share or remote video upgrade
  // NEVER auto-enables camera on participants.
  const initialModeRef = useRef(mode);

  useEffect(() => {
    if (connectionState === ConnectionState.Disconnected) micInitRef.current = false;
    if (connectionState !== ConnectionState.Connected || !room) return;

    if (!micInitRef.current) {
      micInitRef.current = true;
      if (!useCallStore.getState().isMuted) room.localParticipant
        .setMicrophoneEnabled(true)
        .then(() => setMuted(false))
        .catch(() => setMuted(true));
    }

    if (!camInitRef.current) {
      camInitRef.current = true;
      if (initialModeRef.current === 'video') {
        room.localParticipant.setCameraEnabled(true).catch(() => {
          // Gracefully allow joining without camera hardware
        });
      }
    }
  }, [connectionState, room, setMuted]);

  return null;
}

function ParticipantCard({
  participant,
  hostId,
  isSpeaking,
  compact = false,
}: {
  participant: Participant;
  hostId?: string;
  isSpeaking: boolean;
  compact?: boolean;
}) {
  const { data: user } = useUser(participant.identity);
  const displayName = user?.name || user?.username || participant.identity.slice(0, 8);
  const initial = (displayName[0] || 'U').toUpperCase();
  const isHost = participant.identity === hostId;
  const isLocal = participant.isLocal;

  const videoPublication = participant.getTrackPublication(Track.Source.Camera);
  const screenPublication = participant.getTrackPublication(Track.Source.ScreenShare);
  const isCameraEnabled = Boolean(videoPublication?.track && !videoPublication.isMuted);
  const isScreenEnabled = Boolean(screenPublication?.track && !screenPublication.isMuted);

  const audioPublication = participant.getTrackPublication(Track.Source.Microphone);
  const isMuted = !audioPublication || audioPublication.isMuted;

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center rounded-2xl bg-foreground/5 border transition-colors overflow-hidden aspect-video',
        compact ? 'min-h-[110px] max-h-[180px]' : 'min-h-[140px] max-h-[300px]',
        isSpeaking
          ? 'border-emerald-500 ring-2 ring-emerald-500/80 shadow-lg shadow-emerald-500/20'
          : 'border-border/60 shadow-sm'
      )}
    >
      {!participant.isLocal && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20">
          <ListenerControls identity={participant.identity} name={displayName} />
        </div>
      )}
      {isCameraEnabled && videoPublication ? (
        <div className="absolute inset-0 w-full h-full">
          <ParticipantContext.Provider value={participant}>
            <VideoTrack
              trackRef={{
                participant,
                source: Track.Source.Camera,
                publication: videoPublication,
              }}
              className={cn('w-full h-full object-cover', isLocal && '-scale-x-100')}
            />
          </ParticipantContext.Provider>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 z-10">
          <div className="relative">
            <Avatar className={cn(
              compact ? 'w-12 h-12' : 'w-16 h-16 sm:w-20 sm:h-20',
              'border-2 transition-transform',
              isSpeaking ? 'border-emerald-500 scale-105' : 'border-border/60'
            )}>
              <AvatarImage src={user?.avatarUrl || undefined} alt={displayName} />
              <AvatarFallback className="text-xl font-bold bg-primary/10 text-primary">
                {initial}
              </AvatarFallback>
            </Avatar>
            {isSpeaking && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500" />
              </span>
            )}
          </div>
        </div>
      )}

      {isScreenEnabled && (
        <div className="absolute top-2 left-2 z-20 inline-flex items-center gap-1 rounded-full bg-sky-500/85 px-2 py-0.5 text-[10px] font-semibold text-white">
          <Monitor className="w-3 h-3" />
          <span>Presenting</span>
        </div>
      )}

      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-xs px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-white z-20">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-medium truncate max-w-[120px]">{displayName}</span>
          {isLocal && (
            <span className="text-[10px] bg-primary/80 px-1 rounded font-semibold text-primary-foreground">
              You
            </span>
          )}
          {isHost && (
            <span className="text-[10px] bg-amber-500/80 px-1 rounded font-semibold text-black flex items-center gap-0.5">
              <Shield className="w-2.5 h-2.5" />
              Host
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isMuted ? (
            <MicOff className="w-3.5 h-3.5 text-destructive" />
          ) : isSpeaking ? (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          ) : (
            <Mic className="w-3.5 h-3.5 text-white/70" />
          )}
          <ParticipantContext.Provider value={participant}>
            <ConnectionQualityIndicator participant={participant} />
          </ParticipantContext.Provider>
        </div>
      </div>
    </div>
  );
}

function FeaturedScreenBanner({ trackRef }: { trackRef: TrackReference }) {
  const { data: presenter } = useUser(trackRef.participant.identity);
  const label = trackRef.participant.isLocal
    ? 'Your screen share'
    : `${presenter?.name || presenter?.username || trackRef.participant.identity.slice(0, 8)}'s screen`;

  return (
    <div className="relative w-full h-full min-h-[260px] rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl">
      <VideoTrack
        key={trackRef.publication?.trackSid || `${trackRef.participant.identity}-screen`}
        trackRef={trackRef}
        className="w-full h-full object-contain"
      />
      <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 px-3 py-1 text-xs font-medium text-white">
        <Monitor className="w-3.5 h-3.5 text-sky-400" />
        <span>{label}</span>
      </div>
    </div>
  );
}

function GroupCallContent({
  callId,
  hostId,
  connectedAt,
}: {
  callId: string;
  roomName: string;
  hostId?: string;
  mode?: 'audio' | 'video';
  connectedAt?: string;
}) {
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const { setMuted, isDeafened, setDeafened, reset } = useCallStore();
  const room = useRoomContext();
  const participants = useParticipants();
  const speakingParticipants = useSpeakingParticipants();
  const {
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
    localParticipant,
  } = useLocalParticipant();

  const screenTracks = useTracks(
    [{ source: Track.Source.ScreenShare, withPlaceholder: false }],
    { onlySubscribed: false }
  ).filter((t): t is TrackReference => Boolean(t.publication?.track && !t.publication.isMuted));
  const featuredScreen = screenTracks[0];

  const [durationSeconds, setDurationSeconds] = useState(0);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isEndingAll, setIsEndingAll] = useState(false);
  const [isTogglingVideo, setIsTogglingVideo] = useState(false);
  const [isTogglingScreen, setIsTogglingScreen] = useState(false);

  const isHost = currentUserId && hostId && currentUserId === hostId;

  useEffect(() => {
    const startTime = connectedAt ? new Date(connectedAt).getTime() : Date.now();
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setDurationSeconds(Math.max(0, elapsed));
    }, 1000);
    return () => clearInterval(interval);
  }, [connectedAt]);

  const formattedDuration = `${Math.floor(durationSeconds / 60)}:${(durationSeconds % 60)
    .toString()
    .padStart(2, '0')}`;

  const handleToggleMic = async () => {
    if (!localParticipant) return;
    const next = !isMicrophoneEnabled;
    try {
      await localParticipant.setMicrophoneEnabled(next);
      setMuted(!next);
      saveMute('call', !next);
      soundEffects.play(next ? 'unmute' : 'mute');
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Microphone error',
        description: err instanceof Error ? err.message : 'Could not toggle microphone',
      });
    }
  };

  const handleToggleCamera = async () => {
    if (!localParticipant || isTogglingVideo) return;
    const next = !isCameraEnabled;
    setIsTogglingVideo(true);
    try {
      if (next) {
        await ensureCallVideoPermissions(callId);
      }
      await localParticipant.setCameraEnabled(next);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Camera error',
        description: err instanceof Error ? err.message : 'Could not toggle camera',
      });
    } finally {
      setIsTogglingVideo(false);
    }
  };

  const handleToggleScreenShare = async () => {
    if (!localParticipant || isTogglingScreen) return;
    const next = !isScreenShareEnabled;
    setIsTogglingScreen(true);
    try {
      if (next) {
        await ensureCallVideoPermissions(callId);
      }
      await enableScreenShareSafely(localParticipant, next);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Screen share error',
        description: err instanceof Error ? err.message : 'Could not toggle screen share',
      });
    } finally {
      setIsTogglingScreen(false);
    }
  };

  const handleLeaveCall = async () => {
    try {
      setIsLeaving(true);
      await voiceApi.leaveGroupCall(callId);
    } catch {
      // Best-effort
    }
    try {
      room?.disconnect();
    } catch {
      // Ignore
    }
    reset();
  };

  const handleEndCallForEveryone = async () => {
    try {
      setIsEndingAll(true);
      await voiceApi.endGroupCall(callId);
    } catch {
      // Best-effort
    }
    try {
      room?.disconnect();
    } catch {
      // Ignore
    }
    reset();
  };

  const columns = useLayoutChoice(s => s.columns);
  const count = participants.length;
  const gridLayoutClass =
    count <= 1
      ? 'grid-cols-1 max-w-xl mx-auto'
      : count === 2
      ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto'
      : count <= 4
      ? 'grid-cols-2 max-w-4xl mx-auto'
      : count <= 6
      ? 'grid-cols-2 md:grid-cols-3'
      : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5';

  return (
    <div className="w-full h-full flex flex-col bg-background text-foreground relative select-none">
      {/* Top Header Bar */}
      <div className="h-14 border-b px-4 flex items-center justify-between bg-card/80 backdrop-blur-md shrink-0 z-20">
        <div className="flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold leading-none">Group Call</h3>
              <span className="text-[11px] font-medium text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md flex items-center gap-1">
                <Users className="w-3 h-3" />
                {count}/10
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{formattedDuration}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <button onClick={() => useCallStore.getState().setMinimized(true)} className="rounded-full border px-3 py-2">Minimize</button>
        </div>
      </div>

      {/* Main Content Area: Featured Screen Share + Participant Tiles */}
      <div className="flex-1 overflow-y-auto p-4 bg-zinc-950 min-h-0 flex flex-col gap-4">
        {featuredScreen ? (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
            <div className="flex-1 min-h-[260px]">
              <FeaturedScreenBanner trackRef={featuredScreen} />
            </div>
            <div className="lg:w-72 shrink-0 grid grid-cols-2 lg:grid-cols-1 gap-3 overflow-y-auto">
              {participants.map((p) => (
                <ParticipantCard
                  key={p.identity}
                  participant={p}
                  hostId={hostId}
                  compact
                  isSpeaking={speakingParticipants.some((sp) => sp.identity === p.identity)}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className={cn('grid gap-4 w-full auto-rows-fr', !columns && gridLayoutClass)} style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))` } : undefined}>
              {participants.map((p) => (
                <ParticipantCard
                  key={p.identity}
                  participant={p}
                  hostId={hostId}
                  isSpeaking={speakingParticipants.some((sp) => sp.identity === p.identity)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <div className="py-3 px-2 bg-background border-t flex flex-wrap items-center justify-center gap-2 shrink-0 z-20">
          <ListenerControls />
        <Button
          type="button"
          variant={isMicrophoneEnabled ? 'outline' : 'secondary'}
          size="icon"
          className="w-11 h-11 rounded-full shadow-sm"
          onClick={handleToggleMic}
          title={isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'}
          aria-label={isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone'}
        >
          {isMicrophoneEnabled ? (
            <Mic className="w-5 h-5 text-foreground" />
          ) : (
            <MicOff className="w-5 h-5 text-destructive" />
          )}
        </Button>

        <Button
          type="button"
          variant={isCameraEnabled ? 'default' : 'outline'}
          size="icon"
          className="w-11 h-11 rounded-full shadow-sm"
          onClick={handleToggleCamera}
          disabled={isTogglingVideo}
          title={isCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
          aria-label={isCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
        >
          {isCameraEnabled ? (
            <Video className="w-5 h-5" />
          ) : (
            <VideoOff className="w-5 h-5 text-muted-foreground" />
          )}
        </Button>

        <Button
          type="button"
          variant={isScreenShareEnabled ? 'default' : 'outline'}
          size="icon"
          className={cn(
            'w-11 h-11 rounded-full shadow-sm transition-colors',
            isScreenShareEnabled && 'bg-primary text-primary-foreground hover:bg-primary/90'
          )}
          onClick={handleToggleScreenShare}
          disabled={isTogglingScreen}
          title={isScreenShareEnabled ? 'Stop screen share' : 'Share screen'}
          aria-label={isScreenShareEnabled ? 'Stop screen share' : 'Share screen'}
        >
          <ScreenShare className="w-5 h-5" />
        </Button>

        <Button
          type="button"
          variant={isDeafened ? 'secondary' : 'outline'}
          size="icon"
          className="w-11 h-11 rounded-full shadow-sm"
          onClick={() => setDeafened(!isDeafened)}
          title={isDeafened ? 'Unmute speaker' : 'Mute speaker'}
          aria-label={isDeafened ? 'Unmute speaker' : 'Mute speaker'}
        >
          {isDeafened ? (
            <VolumeX className="w-5 h-5 text-destructive" />
          ) : (
            <Volume2 className="w-5 h-5 text-foreground" />
          )}
        </Button>

        <Button
          type="button"
          variant="secondary"
          className="h-11 px-4 rounded-full gap-2 font-medium shadow-sm hover:bg-destructive/15 hover:text-destructive transition-colors"
          onClick={handleLeaveCall}
          disabled={isLeaving || isEndingAll}
          title="Leave group call"
          aria-label="Leave group call"
        >
          {isLeaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <PhoneOff className="w-4 h-4" />}
          <span>Leave Call</span>
        </Button>

        {isHost && (
          <Button
            type="button"
            variant="destructive"
            className="h-11 px-4 rounded-full gap-2 font-medium shadow-md hover:scale-105 transition-transform"
            onClick={handleEndCallForEveryone}
            disabled={isLeaving || isEndingAll}
            title="End call for everyone"
            aria-label="End call for everyone"
          >
            {isEndingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <PhoneOff className="w-4 h-4" />}
            <span>End For Everyone</span>
          </Button>
        )}
      </div>
    </div>
  );
}

export function GroupCallScreen({
  callId,
  roomName,
  livekitUrl,
  token,
  hostId,
  conversationId,
  startedAt,
  connectedAt,
  mode = 'audio',
}: GroupCallScreenProps) {
  const setState = useCallStore((s) => s.setState);
  const isDeafened = useCallStore((s) => s.isDeafened);
  const reset = useCallStore((s) => s.reset);
  const resolvedServerUrl = resolveLivekitPublicUrl(livekitUrl);
  const refreshingRef = useRef(false);

  const handleConnected = React.useCallback(() => {
    refreshingRef.current = false;
    soundEffects.stopRingback();
    soundEffects.play('vc_join');
    const current = useCallStore.getState().state;
    if (current.kind === 'connecting' || current.kind === 'reconnecting') {
      setState({
        ...current,
        kind: 'active',
        connectedAt: current.connectedAt || connectedAt || new Date().toISOString(),
        mode: current.mode || mode,
        isGroup: true,
      });
    }
  }, [setState, connectedAt, mode]);

  const handleDisconnected = React.useCallback(async (reason?: DisconnectReason) => {
    if (
      reason === DisconnectReason.CLIENT_INITIATED ||
      reason === DisconnectReason.ROOM_DELETED ||
      reason === DisconnectReason.PARTICIPANT_REMOVED ||
      reason === DisconnectReason.DUPLICATE_IDENTITY
    ) {
      soundEffects.play('vc_leave');
      reset();
      return;
    }
    const currentState = useCallStore.getState().state;
    if (
      !refreshingRef.current &&
      (currentState.kind === 'active' ||
        currentState.kind === 'connecting' ||
        currentState.kind === 'reconnecting')
    ) {
      refreshingRef.current = true;
      try {
        const fresh = await recoverSession(() => voiceApi.refreshTokens(callId), () => {
          const state = useCallStore.getState().state;
          return 'callId' in state && state.callId === callId && state.kind === currentState.kind;
        });
        if (!fresh) return;
        setState({
          kind: 'reconnecting',
          callId,
          roomName: fresh.roomName || roomName,
          livekitUrl: fresh.livekitUrl,
          token: fresh.token,
          peerId: hostId || '',
          startedAt,
          connectedAt: currentState.connectedAt || connectedAt || new Date().toISOString(),
          mode: currentState.mode || mode,
          isGroup: true,
          conversationId,
          hostId,
        });
        return;
      } catch {
        toast({ title: 'Group call ended' });
        reset();
      } finally {
        refreshingRef.current = false;
      }
    }
  }, [callId, roomName, hostId, conversationId, startedAt, connectedAt, mode, setState, reset]);

  return (
    <div className="fixed inset-0 z-50 flex w-screen h-screen bg-background animate-in fade-in duration-200">
      <LiveKitRoom
        data-lk-theme="default"
        token={token}
        serverUrl={resolvedServerUrl}
        options={{ disconnectOnPageLeave: false }}
        connect={true}
        audio={false}
        video={false}
        onConnected={handleConnected}
        onDisconnected={handleDisconnected}
        className="w-full h-full flex flex-col"
      >
        <GroupCallMediaInitializer mode={mode} />
        <StartAudio label="Click to enable call audio" className="fixed bottom-4 right-4 z-[80] rounded-lg bg-neutral-800 px-3 py-2 text-xs font-semibold text-white shadow-lg" />
        <PersonalAudio muted={isDeafened} />
        <GroupCallContent
          callId={callId}
          roomName={roomName}
          hostId={hostId}
          mode={mode}
          connectedAt={connectedAt}
        />
      </LiveKitRoom>
    </div>
  );
}
