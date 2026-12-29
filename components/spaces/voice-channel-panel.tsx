'use client';
import { saveMute } from '@/lib/voice-preferences';
import { useAuthStore } from '@/lib/auth-store';
import { voiceConnection } from '@/lib/voice-connection';
import { captureOptions } from '@/components/call/room-settings';
import { recoverSession } from '@/lib/call-retry';

import { PersonalAudio } from '@/components/call/personal-audio';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import '@livekit/components-styles';
import {
  RoomContext,
  StartAudio,
  useConnectionState,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useSpeakingParticipants,
} from '@livekit/components-react';
import { ConnectionState, DisconnectReason, RoomEvent, Track, Room, type RoomOptions } from 'livekit-client';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX, Video, VideoOff, Radio } from 'lucide-react';
import { spacesApi } from '@/lib/spaces-api';
import { soundEffects } from '@/lib/sound-effects';
import { resolveLivekitPublicUrl } from '@/lib/live-api';
import { useSpacesStore } from '@/lib/spaces-store';
import { spacesQueryKeys, useVoicePreferences } from '@/hooks/useSpaces';
import { useWsEvent } from '@/hooks/use-ws';
import { useProfile } from '@/hooks/use-profile';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Shared controller so voice controls work anywhere (channel sidebar panel or voice room stage)
let activeRoomInstance: Room | null = null;
let intentionalVoiceLeave = false;
let isTogglingSpaceScreen = false;
export const ACTIVE_VOICE_SESSION_KEY = 'nebron:active-voice';

const SPACE_VOICE_ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  disconnectOnPageLeave: false,
};

const transport = voiceConnection(() => new Room(SPACE_VOICE_ROOM_OPTIONS));

export function saveActiveVoiceSession(v: {
  spaceId: string;
  spaceName: string;
  channelId: string;
  channelName: string;
}) {
  try {
    sessionStorage.setItem(ACTIVE_VOICE_SESSION_KEY, JSON.stringify(v));
  } catch {
    // ignore storage errors
  }
}

export function clearActiveVoiceSession() {
  try {
    sessionStorage.removeItem(ACTIVE_VOICE_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getActiveSpaceVoiceRoom(): Room | null {
  return activeRoomInstance;
}

export async function toggleSpaceVoiceMic(): Promise<void> {
  const store = useSpacesStore.getState();
  if (!store.activeVoice) return;
  if (store.serverMuted) {
    toast({
      variant: 'destructive',
      title: 'Server muted',
      description: 'A moderator has muted you in this space.',
    });
    return;
  }
  if (!store.activeVoice.canPublish) {
    toast({
      variant: 'destructive',
      title: 'Speak permission disabled',
      description: 'You do not have permission to speak in this voice channel.',
    });
    return;
  }

  if (store.pushToTalk || store.activeVoice.isAfkChannel) return;
  const nextMuted = !store.isMuted;
  if (!nextMuted && store.serverDeafened) {
    toast({
      variant: 'destructive',
      title: 'Server deafened',
      description: 'A moderator has deafened you in this space.',
    });
    return;
  }
  store.setMuted(nextMuted);
  if (!nextMuted && store.isDeafened) {
    store.setDeafened(false);
  }
  soundEffects.play(nextMuted ? 'mute' : 'unmute');

  if (activeRoomInstance) {
    try {
      await activeRoomInstance.localParticipant.setMicrophoneEnabled(!nextMuted);
      saveMute('space', nextMuted);
    } catch {
      // Revert optimistic state if mic permission/device fails
      store.setMuted(!nextMuted);
      toast({
        variant: 'destructive',
        title: 'Microphone unavailable',
        description: 'Could not toggle microphone.',
      });
    }
  }
}

export async function toggleSpaceVoiceDeafen(): Promise<void> {
  const store = useSpacesStore.getState();
  if (!store.activeVoice) return;
  if (store.serverDeafened) {
    toast({
      variant: 'destructive',
      title: 'Server deafened',
      description: 'A moderator has deafened you in this space.',
    });
    return;
  }
  const nextDeafened = !store.isDeafened;
  store.setDeafened(nextDeafened);
  soundEffects.play(nextDeafened ? 'mute' : 'unmute');

  if (nextDeafened && activeRoomInstance) {
    await activeRoomInstance.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
  }
}

export async function toggleSpaceVoiceCamera(): Promise<void> {
  const store = useSpacesStore.getState();
  if (!store.activeVoice) return;
  if (!store.isCameraEnabled && store.videoLimitReached) {
    toast({
      variant: 'destructive',
      title: 'Video limit reached',
      description: 'Maximum 25 simultaneous video participants reached (audio-only mode).',
    });
    return;
  }
  const nextCam = !store.isCameraEnabled;
  store.setCameraEnabled(nextCam);

  if (activeRoomInstance) {
    try {
      await activeRoomInstance.localParticipant.setCameraEnabled(nextCam);
    } catch (err: unknown) {
      store.setCameraEnabled(false);
      toast({
        variant: 'destructive',
        title: 'Camera unavailable',
        description: err instanceof Error ? err.message : 'Could not access camera device.',
      });
    }
  }
}

export async function toggleSpaceVoiceScreenShare(): Promise<void> {
  const store = useSpacesStore.getState();
  if (!store.activeVoice || isTogglingSpaceScreen) return;
  if (!activeRoomInstance) return;
  const nextShare = !store.isScreenShareEnabled;
  if (nextShare && store.videoLimitReached) {
    toast({
      variant: 'destructive',
      title: 'Video limit reached',
      description: 'Maximum simultaneous video streams reached.',
    });
    return;
  }
  isTogglingSpaceScreen = true;
  try {
    if (nextShare) {
      try {
        await activeRoomInstance.localParticipant.setScreenShareEnabled(true, captureOptions(true));
      } catch (err: any) {
        if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return;
        await activeRoomInstance.localParticipant.setScreenShareEnabled(true, captureOptions(false));
      }
    } else {
      await activeRoomInstance.localParticipant.setScreenShareEnabled(false);
    }
    store.setScreenShareEnabled(nextShare);
    soundEffects.play(nextShare ? 'screen_share_on' : 'screen_share_off');
  } catch (err: any) {
    if (err?.name !== 'NotAllowedError' && err?.name !== 'AbortError') {
      toast({
        variant: 'destructive',
        title: 'Screen share unavailable',
        description: err instanceof Error ? err.message : 'Could not share screen.',
      });
    }
  } finally {
    isTogglingSpaceScreen = false;
  }
}

export function leaveSpaceVoice(): void {
  intentionalVoiceLeave = true;
  clearActiveVoiceSession();
  const current = useSpacesStore.getState().activeVoice;
  if (current) {
    soundEffects.play('vc_leave');
  }
  transport.close();
  activeRoomInstance = null;
  if (current) {
    spacesApi.leaveVoiceChannel(current.spaceId, current.channelId).catch(() => undefined);
  }
  useSpacesStore.getState().clearActiveVoice();
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function SpaceVoiceRoomBridge({
  channelId,
  canPublish,
  prefsReady,
}: {
  prefsReady: boolean;
  channelId: string;
  canPublish: boolean;
}) {
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const participants = useParticipants();
  const speaking = useSpeakingParticipants();
  const { isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } = useLocalParticipant();
  const setChannelParticipants = useSpacesStore((s) => s.setChannelParticipants);
  const setMuted = useSpacesStore((s) => s.setMuted);
  const setCameraEnabled = useSpacesStore((s) => s.setCameraEnabled);
  const setScreenShareEnabled = useSpacesStore((s) => s.setScreenShareEnabled);
  const setLocalSpeaking = useSpacesStore((s) => s.setLocalSpeaking);
  const localSpeaking = useSpacesStore((s) => s.localSpeaking);
  const storeMuted = useSpacesStore((s) => s.isMuted);
  const isDeafened = useSpacesStore((s) => s.isDeafened);
  const [trackSyncTick, setTrackSyncTick] = useState(0);
  const pushToTalk = useSpacesStore((s) => s.pushToTalk);
  const pttKey = useSpacesStore((s) => s.pttKey);
  const serverMuted = useSpacesStore((s) => s.serverMuted);
  const serverDeafened = useSpacesStore((s) => s.serverDeafened);
  const isAfkChannel = useSpacesStore((s) => Boolean(s.activeVoice?.isAfkChannel));
  const didInitMicRef = useRef<Room | null>(null);

  useEffect(() => {
    activeRoomInstance = room;
    return () => {
      if (activeRoomInstance === room) {
        activeRoomInstance = null;
      }
    };
  }, [room]);

  // Only auto-enable mic ONCE upon initial connection; never auto-unmute when
  // serverMuted clears or voicePrefs resolves after a manual mute/deafen.
  useEffect(() => {
    if (connectionState === ConnectionState.Disconnected) didInitMicRef.current = null;
    if (connectionState !== ConnectionState.Connected || !prefsReady) return;
    activeRoomInstance = room;
    const mustMute = !canPublish || pushToTalk || serverMuted || serverDeafened || isAfkChannel || isDeafened;
    if (didInitMicRef.current !== room) {
      didInitMicRef.current = room;
      const enableOnJoin = !mustMute && !storeMuted;
      room.localParticipant.setMicrophoneEnabled(enableOnJoin).catch(() => {
        setMuted(true);
      });
      return;
    }
    if (mustMute) {
      room.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
    }
  }, [room, connectionState, prefsReady, canPublish, pushToTalk, serverMuted, serverDeafened, isAfkChannel, isDeafened, storeMuted, setMuted]);

  // Push-to-talk keydown/keyup listeners (muted unless held)
  useEffect(() => {
    if (!pushToTalk || !canPublish || serverMuted || serverDeafened || isDeafened || isAfkChannel) return;
    const matchesPtt = (e: KeyboardEvent) =>
      e.key === pttKey || e.code === pttKey || (pttKey === 'Space' && e.code === 'Space');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || isEditableElement(e.target) || !matchesPtt(e)) return;
      setMuted(false);
      room.localParticipant.setMicrophoneEnabled(true).catch(() => undefined);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!matchesPtt(e)) return;
      setMuted(true);
      room.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
    };

    const handleBlur = () => {
      setMuted(true);
      room.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [room, pushToTalk, pttKey, canPublish, serverMuted, serverDeafened, isDeafened, isAfkChannel, setMuted]);

  useEffect(() => {
    if (connectionState === ConnectionState.Connected && didInitMicRef.current === room &&
        (isMicrophoneEnabled || room.localParticipant.getTrackPublication(Track.Source.Microphone))) {
      setMuted(!isMicrophoneEnabled);
    }
  }, [isMicrophoneEnabled, setMuted, connectionState, room]);

  useEffect(() => {
    setCameraEnabled(isCameraEnabled);
  }, [isCameraEnabled, setCameraEnabled]);

  useEffect(() => {
    setScreenShareEnabled(isScreenShareEnabled);
  }, [isScreenShareEnabled, setScreenShareEnabled]);

  // Fast (<50ms) local microphone VAD via Web Audio AnalyserNode so green speaking ring reacts instantaneously
  const localMicTrack = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track
    ?.mediaStreamTrack;
  useEffect(() => {
    if (!localMicTrack || !isMicrophoneEnabled || isDeafened || serverMuted) {
      setLocalSpeaking(false);
      return;
    }
    let audioCtx: AudioContext | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtx();
      const source = audioCtx.createMediaStreamSource(new MediaStream([localMicTrack]));
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let lastState = false;
      let holdUntil = 0;

      timer = setInterval(() => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const now = Date.now();
        if (rms > 0.015) {
          holdUntil = now + 220;
        }
        const nextSpeaking = now < holdUntil;
        if (nextSpeaking !== lastState) {
          lastState = nextSpeaking;
          setLocalSpeaking(nextSpeaking);
        }
      }, 50);
    } catch {
      // Ignore if AudioContext unavailable
    }
    return () => {
      if (timer) clearInterval(timer);
      setLocalSpeaking(false);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, [localMicTrack, isMicrophoneEnabled, isDeafened, serverMuted, setLocalSpeaking]);

  useEffect(() => {
    if (!room) return;
    const bump = () => setTrackSyncTick((t) => t + 1);
    room.on(RoomEvent.TrackMuted, bump);
    room.on(RoomEvent.TrackUnmuted, bump);
    room.on(RoomEvent.TrackSubscribed, bump);
    room.on(RoomEvent.TrackUnsubscribed, bump);
    room.on(RoomEvent.LocalTrackPublished, bump);
    room.on(RoomEvent.LocalTrackUnpublished, bump);
    return () => {
      room.off(RoomEvent.TrackMuted, bump);
      room.off(RoomEvent.TrackUnmuted, bump);
      room.off(RoomEvent.TrackSubscribed, bump);
      room.off(RoomEvent.TrackUnsubscribed, bump);
      room.off(RoomEvent.LocalTrackPublished, bump);
      room.off(RoomEvent.LocalTrackUnpublished, bump);
    };
  }, [room]);

  useEffect(() => {
    const speakingIds = new Set(speaking.map((p) => p.identity));
    const mapped = participants.map((p) => {
      const micPub = p.getTrackPublication(Track.Source.Microphone);
      const camPub = p.getTrackPublication(Track.Source.Camera);
      const screenPub = p.getTrackPublication(Track.Source.ScreenShare);
      const isLocal = p.identity === room.localParticipant.identity;
      return {
        identity: p.identity,
        isSpeaking: isLocal ? localSpeaking || speakingIds.has(p.identity) : speakingIds.has(p.identity),
        isMuted: isLocal ? storeMuted || !isMicrophoneEnabled || serverMuted : !micPub || micPub.isMuted,
        isDeafened: isLocal ? isDeafened : undefined,
        isCameraEnabled: isLocal ? isCameraEnabled : Boolean(camPub && !camPub.isMuted),
        isScreenShareEnabled: isLocal ? isScreenShareEnabled : Boolean(screenPub && !screenPub.isMuted),
      };
    });
    setChannelParticipants(channelId, mapped);
  }, [
    channelId,
    room.localParticipant.identity,
    participants,
    speaking,
    localSpeaking,
    storeMuted,
    isMicrophoneEnabled,
    isDeafened,
    isCameraEnabled,
    isScreenShareEnabled,
    serverMuted,
    trackSyncTick,
    setChannelParticipants,
  ]);

  return null;
}

export function SpaceVoiceHost() {
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const { data: voicePrefs, isError: prefsError } = useVoicePreferences();
  const activeVoice = useSpacesStore((s) => s.activeVoice);
  const isDeafened = useSpacesStore((s) => s.isDeafened);
  const setVoiceConnectionState = useSpacesStore((s) => s.setVoiceConnectionState);
  const clearActiveVoice = useSpacesStore((s) => s.clearActiveVoice);
  const setActiveVoice = useSpacesStore((s) => s.setActiveVoice);
  const setServerModeration = useSpacesStore((s) => s.setServerModeration);
  const setVoicePrefs = useSpacesStore((s) => s.setVoicePrefs);

  useEffect(() => {
    if (!voicePrefs) return;
    setVoicePrefs({
      pushToTalk: voicePrefs.pushToTalk,
      pttKey: voicePrefs.pttKey,
      afkAutoMove: voicePrefs.afkAutoMove,
    });
  }, [voicePrefs, setVoicePrefs]);

  useWsEvent(
    'space.voice_state',
    async (payload: {
      spaceId?: string;
      channelId?: string;
      action?: string;
      userId?: string;
      afkChannelId?: string;
      serverMuted?: boolean;
      serverDeafened?: boolean;
    }) => {
      if (!payload?.spaceId || !payload.channelId) return;
      queryClient.invalidateQueries({
        queryKey: spacesQueryKeys.voiceState(payload.spaceId, payload.channelId),
      });
      if (payload.afkChannelId) {
        queryClient.invalidateQueries({
          queryKey: spacesQueryKeys.voiceState(payload.spaceId, payload.afkChannelId),
        });
      }

      if (!profile?.userId || payload.userId !== profile.userId) return;

        if (
          payload.action === 'moved_afk' &&
          payload.afkChannelId &&
          activeVoice?.spaceId === payload.spaceId
        ) {
          try {
            const res = await spacesApi.joinVoiceChannel(payload.spaceId, payload.afkChannelId);
            // Guard against user leaving VC while AFK join request was in flight
            if (useSpacesStore.getState().activeVoice?.spaceId !== payload.spaceId) return;
            setActiveVoice({
            spaceId: payload.spaceId,
            spaceName: activeVoice.spaceName,
            channelId: payload.afkChannelId,
            channelName: 'AFK',
            roomName: res.roomName,
            livekitUrl: res.livekitUrl,
            token: res.token,
            canPublish: false,
            canPublishVideo: false,
            videoLimitReached: res.videoLimitReached,
            serverMuted: res.serverMuted,
            serverDeafened: res.serverDeafened,
            isAfkChannel: true,
            joinedAt: new Date().toISOString(),
          });
          toast({
            title: 'Moved to AFK channel',
            description: 'You were moved due to inactivity while muted.',
          });
        } catch {
          toast({
            variant: 'destructive',
            title: 'AFK move failed',
            description: 'Could not move to the AFK channel right now.',
          });
        }
        return;
      }

      if (
        payload.action === 'updated' &&
        activeVoice?.spaceId === payload.spaceId &&
        (payload.serverMuted !== undefined || payload.serverDeafened !== undefined)
      ) {
        setServerModeration({
          serverMuted: payload.serverMuted,
          serverDeafened: payload.serverDeafened,
        });
        if ((payload.serverMuted || payload.serverDeafened) && activeRoomInstance) {
          activeRoomInstance.localParticipant.setMicrophoneEnabled(false).catch(() => undefined);
        }
        if (payload.serverMuted) {
          toast({
            variant: 'destructive',
            title: 'Server muted',
            description: 'A moderator server-muted your microphone.',
          });
        } else if (payload.serverDeafened) {
          toast({
            variant: 'destructive',
            title: 'Server deafened',
            description: 'A moderator server-deafened your audio.',
          });
        }
      }
    }
  );

  // Warn before page refresh/close while connected to a voice channel & persist for auto-rejoin
  useEffect(() => {
    if (!activeVoice) return;
    saveActiveVoiceSession({
      spaceId: activeVoice.spaceId,
      spaceName: activeVoice.spaceName,
      channelId: activeVoice.channelId,
      channelName: activeVoice.channelName,
    });
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'You are currently in a voice channel. Are you sure you want to leave?';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [activeVoice]);

  const serverDeafened = useSpacesStore((s) => s.serverDeafened);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, []);

  const handleConnected = useCallback(() => {
    intentionalVoiceLeave = false;
    reconnectAttemptsRef.current = 0;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    soundEffects.play('vc_join');
    setVoiceConnectionState('connected');
  }, [setVoiceConnectionState]);

  const handleDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      activeRoomInstance = null;
      if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
        intentionalVoiceLeave = false;
        reconnectAttemptsRef.current = 0;
        clearActiveVoiceSession();
        toast({
          title: 'Disconnected from voice',
          description: 'You joined this voice channel from another tab or device.',
        });
        clearActiveVoice();
        return;
      }
      if (
        intentionalVoiceLeave ||
        reason === DisconnectReason.CLIENT_INITIATED ||
        reason === DisconnectReason.PARTICIPANT_REMOVED ||
        reason === DisconnectReason.ROOM_DELETED
      ) {
        const wasIntentional = intentionalVoiceLeave;
        intentionalVoiceLeave = false;
        reconnectAttemptsRef.current = 0;
        clearActiveVoiceSession();
        if (!wasIntentional) {
          soundEffects.play('vc_leave');
        }
        clearActiveVoice();
        return;
      }
      // Transient drop — keep activeVoice and refresh token/rejoin with backoff
      setVoiceConnectionState('connecting');
      const current = useSpacesStore.getState().activeVoice;
      if (current && reconnectAttemptsRef.current < 4 && !reconnectTimerRef.current) {
        const attempt = reconnectAttemptsRef.current++;
        const delayMs = Math.min(1000 * 2 ** attempt, 8000);
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          if (intentionalVoiceLeave) return;
          const latest = useSpacesStore.getState().activeVoice;
          if (!latest || latest.joinedAt !== current.joinedAt) return;
          recoverSession(() => spacesApi.joinVoiceChannel(latest.spaceId, latest.channelId),
            () => !intentionalVoiceLeave && useSpacesStore.getState().activeVoice?.joinedAt === latest.joinedAt)
            .then((res) => {
              if (!res || intentionalVoiceLeave) return;
              useSpacesStore.getState().updateActiveVoiceToken({
                roomName: res.roomName,
                livekitUrl: res.livekitUrl,
                token: res.token,
                canPublish: res.canPublish,
                canPublishVideo: res.canPublishVideo,
                videoLimitReached: res.videoLimitReached,
                serverMuted: res.serverMuted,
                serverDeafened: res.serverDeafened,
                isAfkChannel: res.isAfkChannel,
              });
            })
            .catch(() => {
              if (useSpacesStore.getState().activeVoice?.joinedAt !== latest.joinedAt) return;
              clearActiveVoiceSession();
              clearActiveVoice();
              toast({ title: 'Voice disconnected. Rejoin to retry.' });
            });
        }, delayMs);
      } else if (reconnectAttemptsRef.current >= 4) {
        clearActiveVoiceSession();
        setVoiceConnectionState('disconnected');
        toast({
          variant: 'destructive',
          title: 'Voice disconnected',
          description: 'Could not reconnect. Please rejoin the voice channel.',
        });
      }
    },
    [setVoiceConnectionState, clearActiveVoice]
  );

  const handleRoomError = useCallback((err: Error) => {
    toast({
      variant: 'destructive',
      title: 'Voice connection issue',
      description: err.message,
    });
  }, []);

  const [room, setRoom] = useState<Room>();
  const session = activeVoice?.joinedAt;
  const token = activeVoice?.token;
  const url = activeVoice?.livekitUrl;
  const pushToTalk = useSpacesStore(s => s.pushToTalk);

  useEffect(() => {
    if (!session || !token || !url) return;
    intentionalVoiceLeave = false;
    const lease = transport.acquire(session, token, r => r.connect(resolveLivekitPublicUrl(url), token));
    const current = lease.room;
    let attached = true;
    const valid = () => attached && useSpacesStore.getState().activeVoice?.joinedAt === session;
    const connected = () => {
      if (valid() && useSpacesStore.getState().voiceConnectionState !== 'connected') handleConnected();
    };
    const disconnected = (reason?: DisconnectReason) => {
      if (valid()) handleDisconnected(reason);
    };
    current.on(RoomEvent.Disconnected, disconnected);
    current.on(RoomEvent.Connected, connected);
    setRoom(current);
    lease.ready.then(() => {
      if (current.state === ConnectionState.Connected) connected();
    }).catch(err => {
      if (!valid() || reconnectTimerRef.current) return;
      handleRoomError(err);
      disconnected();
    });
    const unsubscribe = useAuthStore.subscribe((state, prev) => {
      if (state.status === 'unauthenticated' || state.user?.userId !== prev.user?.userId) {
        leaveSpaceVoice();
      }
    });
    return () => {
      attached = false;
      unsubscribe();
      current.off(RoomEvent.Connected, connected);
      current.off(RoomEvent.Disconnected, disconnected);
      if (!useSpacesStore.getState().activeVoice || useAuthStore.getState().status === 'unauthenticated') {
        transport.close();
      } else {
        lease.release();
      }
    };
  }, [session, token, url, handleConnected, handleDisconnected, handleRoomError]);

  if (!activeVoice || !room) return null;

  return (
    <div className="contents">
      <RoomContext.Provider value={room}>
        <StartAudio label="Click to enable voice audio" className="fixed bottom-4 right-4 z-[80] rounded-lg bg-neutral-800 px-3 py-2 text-xs font-semibold text-white shadow-lg" />
        <PersonalAudio space muted={isDeafened || serverDeafened} />
        <SpaceVoiceRoomBridge
          channelId={activeVoice.channelId}
          prefsReady={prefsError || (Boolean(voicePrefs) && pushToTalk === Boolean(voicePrefs?.pushToTalk))}
          canPublish={activeVoice.canPublish}
        />
      </RoomContext.Provider>
    </div>
  );
}

export function VoiceChannelPanel() {
  const activeVoice = useSpacesStore((s) => s.activeVoice);
  const voiceConnectionState = useSpacesStore((s) => s.voiceConnectionState);
  const isMuted = useSpacesStore((s) => s.isMuted);
  const isDeafened = useSpacesStore((s) => s.isDeafened);
  const serverMuted = useSpacesStore((s) => s.serverMuted);
  const pushToTalk = useSpacesStore((s) => s.pushToTalk);
  const pttKey = useSpacesStore((s) => s.pttKey);
  const isCameraEnabled = useSpacesStore((s) => s.isCameraEnabled);
  const setDeafened = useSpacesStore((s) => s.setDeafened);

  if (!activeVoice) return null;

  return (
    <div
      data-testid="voice-connected-panel"
      className="border-t bg-emerald-500/10 px-3 py-2.5 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/spaces/${activeVoice.spaceId}/channels/${activeVoice.channelId}`}
          className="min-w-0 flex-1 group"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
            <Radio className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span className="truncate">
              {voiceConnectionState === 'connected' ? 'Voice Connected' : 'Connecting...'}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground truncate group-hover:underline">
            #{activeVoice.channelName}
            {pushToTalk ? ` · PTT (${pttKey})` : ''}
            {serverMuted ? ' · Server Muted' : ''}
          </p>
        </Link>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={leaveSpaceVoice}
          aria-label="Leave voice channel"
          title="Leave voice channel"
          className="h-7 w-7 text-destructive hover:bg-destructive/15 shrink-0"
        >
          <PhoneOff className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant={isMuted ? 'destructive' : 'outline'}
          size="sm"
          onClick={() => toggleSpaceVoiceMic()}
          className="h-7 flex-1 text-xs px-2 gap-1"
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{isMuted ? 'Muted' : 'Mic'}</span>
        </Button>

        <Button
          type="button"
          variant={isDeafened ? 'destructive' : 'outline'}
          size="icon"
          onClick={() => void toggleSpaceVoiceDeafen()}
          className="h-7 w-7 shrink-0"
          aria-label={isDeafened ? 'Undeafen audio' : 'Deafen audio'}
          title={isDeafened ? 'Undeafen' : 'Deafen'}
        >
          {isDeafened ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </Button>

        <Button
          type="button"
          variant={isCameraEnabled ? 'default' : 'outline'}
          size="icon"
          onClick={() => toggleSpaceVoiceCamera()}
          className={cn('h-7 w-7 shrink-0')}
          aria-label={isCameraEnabled ? 'Turn off camera' : 'Turn on camera'}
          title={isCameraEnabled ? 'Camera off' : 'Camera on'}
        >
          {isCameraEnabled ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
        </Button>
      </div>
    </div>
  );
}
