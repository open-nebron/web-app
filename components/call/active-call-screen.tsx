'use client';
import { recoverSession } from '@/lib/call-retry';
import { CallIdentity } from './call-identity';

import { PersonalAudio, ListenerControls } from '@/components/call/personal-audio';

import React, { useState, useEffect, useRef } from 'react';
import '@livekit/components-styles';
import {
  LiveKitRoom,
  StartAudio,
  VideoTrack,
  useConnectionState,
  useRemoteParticipants,
  useLocalParticipant,
  useRoomContext,
  useTracks,
  ParticipantContext,
  ConnectionQualityIndicator,
} from '@livekit/components-react';
import type { TrackReference } from '@livekit/components-react';
import { ConnectionState, DisconnectReason, RoomEvent, Track } from 'livekit-client';
import { useCallStore } from '@/lib/call-store';
import { voiceApi } from '@/lib/voice-api';
import { soundEffects } from '@/lib/sound-effects';
import { resolveLivekitPublicUrl } from '@/lib/live-api';
import { useUser } from '@/hooks/use-user';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AlertCircle, Minimize2, Monitor, Wifi } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { CallControls } from './call-controls';
import { cn } from '@/lib/utils';

export interface ActiveCallScreenProps {
  callId: string;
  roomName: string;
  livekitUrl: string;
  token: string;
  peerId: string;
  startedAt: string;
  connectedAt?: string;
  mode?: 'audio' | 'video';
}

function CallMediaInitializer({
  mode,
}: {
  mode: 'audio' | 'video';
}) {
  const connectionState = useConnectionState();
  const room = useRoomContext();
  const setMuted = useCallStore((s) => s.setMuted);
  const micInitializedRef = useRef(false);
  const camInitializedRef = useRef(false);
  // Capture initial join mode once so remote/screen-share `call.mode_changed`
  // NEVER auto-enables the local camera mid-call.
  const initialModeRef = useRef(mode);

  useEffect(() => {
    if (connectionState === ConnectionState.Disconnected) micInitializedRef.current = false;
    if (connectionState !== ConnectionState.Connected || !room) return;

    if (!micInitializedRef.current) {
      micInitializedRef.current = true;
      if (!useCallStore.getState().isMuted) room.localParticipant
        .setMicrophoneEnabled(true)
        .then(() => setMuted(false))
        .catch(() => {
          // Hardware missing or permission denied -> remain muted/listen-only cleanly
          setMuted(true);
        });
    }

    if (!camInitializedRef.current) {
      camInitializedRef.current = true;
      if (initialModeRef.current === 'video') {
        room.localParticipant.setCameraEnabled(true).catch((err) => {
          const msg = err instanceof Error ? err.message : '';
          if (msg) {
            toast({
              title: 'Camera unavailable',
              description: 'Continuing call without local camera. You can still share your screen.',
            });
          }
        });
      }
    }
  }, [connectionState, room, setMuted]);

  return null;
}

function CallRoomSync({
  connectedAt,
  onDurationTick,
}: {
  connectedAt?: string;
  onDurationTick: (sec: number) => void;
}) {
  const room = useRoomContext();
  const setPeerDisconnected = useCallStore((s) => s.setPeerDisconnected);

  useEffect(() => {
    if (!room) return;

    const handleReconnecting = () => {
      const current = useCallStore.getState().state;
      if (current.kind === 'active') {
        useCallStore.getState().setState({
          ...current,
          kind: 'reconnecting',
        });
      }
    };

    const handleReconnected = () => {
      setPeerDisconnected(false);
      const current = useCallStore.getState().state;
      if (current.kind === 'reconnecting') {
        useCallStore.getState().setState({
          ...current,
          kind: 'active',
        });
      }
    };

    const handleParticipantConnected = () => {
      setPeerDisconnected(false);
    };

    room.on(RoomEvent.Reconnecting, handleReconnecting);
    room.on(RoomEvent.Reconnected, handleReconnected);
    room.on(RoomEvent.ParticipantConnected, handleParticipantConnected);

    return () => {
      room.off(RoomEvent.Reconnecting, handleReconnecting);
      room.off(RoomEvent.Reconnected, handleReconnected);
      room.off(RoomEvent.ParticipantConnected, handleParticipantConnected);
    };
  }, [room, setPeerDisconnected]);

  useEffect(() => {
    const startTime = connectedAt ? new Date(connectedAt).getTime() : Date.now();
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      onDurationTick(Math.max(0, elapsed));
    }, 1000);
    return () => clearInterval(interval);
  }, [connectedAt, onDurationTick]);

  return null;
}

function ActiveTrackTile({
  trackRef,
  label,
  className,
  objectContain = false,
  mirror = false,
}: {
  trackRef: TrackReference;
  label?: string;
  className?: string;
  objectContain?: boolean;
  mirror?: boolean;
}) {
  return (
    <div className={cn('relative overflow-hidden bg-zinc-950', className)}>
      <VideoTrack
        key={trackRef.publication?.trackSid || `${trackRef.participant.identity}-${trackRef.source}`}
        trackRef={trackRef}
        className={cn(
          'w-full h-full',
          objectContain ? 'object-contain' : 'object-cover',
          mirror && '-scale-x-100'
        )}
      />
      {label && (
        <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/65 backdrop-blur-md px-2 py-0.5 text-[11px] font-medium text-white border border-white/10">
          {label}
        </div>
      )}
    </div>
  );
}

function CallStageUI({
  callId,
  peerId,
  connectedAt,
  mode,
}: {
  callId: string;
  peerId: string;
  connectedAt?: string;
  mode: 'audio' | 'video';
}) {
  const { state, peerDisconnected } = useCallStore();
  const { data: peerUser } = useUser(peerId);
  const { localParticipant } = useLocalParticipant();
  const remoteParticipants = useRemoteParticipants();
  const peerParticipant = remoteParticipants[0];
  const activeParticipant = peerParticipant || localParticipant;

  const [durationSeconds, setDurationSeconds] = useState(0);

  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: false },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  );

  const activeTracks = tracks.filter(
    (t): t is TrackReference =>
      Boolean(t.publication?.track && !t.publication.isMuted)
  );

  const screenTracks = activeTracks.filter(
    (t) => t.source === Track.Source.ScreenShare
  );
  const cameraTracks = activeTracks.filter(
    (t) => t.source === Track.Source.Camera
  );

  const remoteScreen = screenTracks.find((t) => !t.participant.isLocal);
  const localScreen = screenTracks.find((t) => t.participant.isLocal);
  const primaryScreen = remoteScreen || localScreen;

  const remoteCamera = cameraTracks.find((t) => !t.participant.isLocal);
  const localCamera = cameraTracks.find((t) => t.participant.isLocal);

  const hasAnyVisualMedia = screenTracks.length > 0 || cameraTracks.length > 0 || mode === 'video';
  const isReconnecting = state.kind === 'reconnecting';
  const displayName = peerUser?.name || peerUser?.username || (hasAnyVisualMedia ? 'Video Call' : 'Voice Call');
  const initial = (displayName[0] || 'C').toUpperCase();
  const formattedDuration = `${Math.floor(durationSeconds / 60)}:${(durationSeconds % 60)
    .toString()
    .padStart(2, '0')}`;

  if (!hasAnyVisualMedia) {
    return (
      <>
        <CallRoomSync connectedAt={connectedAt} onDurationTick={setDurationSeconds} />
        <div className="w-full max-w-md bg-background border shadow-2xl rounded-3xl p-4 text-center space-y-4 flex flex-col items-center relative">
          <div className="w-full flex items-center justify-between text-xs text-muted-foreground px-1">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Voice Call</span>
            </div>
            <div className="flex items-center gap-2">
              {activeParticipant ? (
                <ParticipantContext.Provider value={activeParticipant}>
                  <ConnectionQualityIndicator participant={activeParticipant} />
                </ParticipantContext.Provider>
              ) : (
                <Wifi className="w-3.5 h-3.5" />
              )}
              <button
                type="button"
                onClick={() => useCallStore.getState().setMinimized(true)}
                title="Minimize call"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {peerDisconnected && (
            <div className="w-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs px-3 py-2 rounded-lg flex items-center gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0 animate-bounce" />
              <span>Peer disconnected. Waiting for reconnect...</span>
            </div>
          )}

          {isReconnecting && (
            <div className="w-full bg-destructive/10 border border-destructive/20 text-destructive text-xs px-3 py-2 rounded-lg flex items-center gap-2 text-left">
              <Wifi className="w-4 h-4 shrink-0 animate-pulse" />
              <span>Network dropped. Reconnecting audio...</span>
            </div>
          )}

          <CallIdentity name={displayName} user={peerUser} video={false} status={isReconnecting ? 'Reconnecting' : peerParticipant ? 'In call' : 'Waiting'} time={formattedDuration} />

          <CallControls callId={callId} mode={mode}>
            <ListenerControls />
            {peerParticipant && <ListenerControls identity={peerParticipant.identity} name={displayName} />}
          </CallControls>
        </div>
      </>
    );
  }

  return (
    <>
      <CallRoomSync connectedAt={connectedAt} onDurationTick={setDurationSeconds} />
      <div className="w-full h-full flex flex-col bg-background text-foreground relative select-none">
        {/* Top Bar */}
        <div className="h-14 border-b px-4 flex items-center justify-between bg-card/80 backdrop-blur-md shrink-0 z-20">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <h3 className="text-sm font-semibold leading-none">{displayName}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{formattedDuration}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {primaryScreen && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-500/30 px-2.5 py-0.5 text-xs font-medium text-sky-400">
                <Monitor className="w-3.5 h-3.5" />
                <span>{primaryScreen.participant.isLocal ? 'Sharing your screen' : `${displayName} is sharing screen`}</span>
              </span>
            )}
            {peerDisconnected && (
              <span className="text-xs text-amber-500 font-medium animate-pulse">
                Peer reconnecting...
              </span>
            )}
            {isReconnecting && (
              <span className="text-xs text-destructive font-medium animate-pulse">
                Reconnecting...
              </span>
            )}
            <button
              type="button"
              onClick={() => useCallStore.getState().setMinimized(true)}
              title="Minimize call"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Video / Screen Share Stage */}
        <div className="flex-1 relative overflow-hidden flex items-center justify-center min-h-0 bg-zinc-950 p-3">
          {primaryScreen ? (
            <ActiveTrackTile
              trackRef={primaryScreen}
              objectContain
              className="w-full h-full rounded-2xl border border-white/10 shadow-2xl"
              label={
                primaryScreen.participant.isLocal
                  ? 'Your screen share'
                  : `${displayName}'s screen`
              }
            />
          ) : remoteCamera ? (
            <ActiveTrackTile
              trackRef={remoteCamera}
              objectContain
              className="w-full h-full rounded-2xl border border-white/10 shadow-2xl"
              label={displayName}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 text-center text-white/90">
              <Avatar className="w-28 h-28 border-4 border-white/15 shadow-2xl">
                <AvatarImage src={peerUser?.avatarUrl || undefined} alt={displayName} />
                <AvatarFallback className="text-3xl font-bold bg-zinc-800 text-white">
                  {initial}
                </AvatarFallback>
              </Avatar>
              <div className="space-y-1">
                <p className="text-base font-semibold">{displayName}</p>
                <p className="text-xs text-white/60">
                  {peerParticipant ? 'Camera is turned off' : 'Waiting for peer to join...'}
                </p>
              </div>
            </div>
          )}

          {/* Floating PiP Tiles for secondary camera feeds */}
          <div className="absolute bottom-4 right-4 z-20 flex items-end gap-2.5">
            {primaryScreen && remoteCamera && (
              <ActiveTrackTile
                trackRef={remoteCamera}
                label={displayName}
                className="w-36 sm:w-48 aspect-video rounded-xl border-2 border-white/25 shadow-2xl"
              />
            )}
            {localCamera && (
              <ActiveTrackTile
                trackRef={localCamera}
                label="You"
                mirror
                className="w-32 sm:w-44 aspect-video rounded-xl border-2 border-primary/80 shadow-2xl"
              />
            )}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="py-3 px-2 bg-background border-t flex justify-center shrink-0 z-20">
          <CallControls callId={callId} mode={mode}>
            <ListenerControls />
            {peerParticipant && <ListenerControls identity={peerParticipant.identity} name={displayName} />}
          </CallControls>
        </div>
      </div>
    </>
  );
}

export function ActiveCallScreen({
  callId,
  roomName,
  livekitUrl,
  token,
  peerId,
  startedAt,
  connectedAt,
  mode = 'audio',
}: ActiveCallScreenProps) {
  const setState = useCallStore((s) => s.setState);
  const isDeafened = useCallStore((s) => s.isDeafened);
  const reset = useCallStore((s) => s.reset);
  const resolvedServerUrl = resolveLivekitPublicUrl(livekitUrl);
  const refreshingRef = useRef(false);

  const handleConnected = React.useCallback(() => {
    refreshingRef.current = false;
    soundEffects.stopRingback();
    soundEffects.play('call_connect');
    const current = useCallStore.getState().state;
    if (current.kind === 'connecting' || current.kind === 'reconnecting') {
      setState({
        ...current,
        kind: 'active',
        connectedAt: current.connectedAt || connectedAt || new Date().toISOString(),
        mode: current.mode || mode,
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
      soundEffects.play('call_end');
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
          peerId,
          startedAt,
          connectedAt: currentState.connectedAt || connectedAt || new Date().toISOString(),
          mode: currentState.mode || mode,
        });
        return;
      } catch {
        toast({ title: 'Call ended' });
        reset();
      } finally {
        refreshingRef.current = false;
      }
    }
  }, [callId, roomName, peerId, startedAt, connectedAt, mode, setState, reset]);

  const handleError = React.useCallback((err: Error) => {
    console.error('[LiveKit] Room error:', err);
  }, []);

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex',
        mode === 'video'
          ? 'w-screen h-screen bg-background'
          : 'items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200'
      )}
    >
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
        onError={handleError}
        className="w-full h-full flex flex-col items-center justify-center"
      >
        <CallMediaInitializer mode={mode} />
        <StartAudio label="Click to enable call audio" className="fixed bottom-4 right-4 z-[80] rounded-lg bg-neutral-800 px-3 py-2 text-xs font-semibold text-white shadow-lg" />
        <PersonalAudio muted={isDeafened} />
        <CallStageUI
          callId={callId}
          peerId={peerId}
          connectedAt={connectedAt}
          mode={mode}
        />
      </LiveKitRoom>
    </div>
  );
}
