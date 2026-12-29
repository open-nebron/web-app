'use client';
import { saveMute } from '@/lib/voice-preferences';
import { captureOptions } from '@/components/call/room-settings';

import React, { useState } from 'react';
import {
  useLocalParticipant,
  useRoomContext,
} from '@livekit/components-react';
import { useCallStore } from '@/lib/call-store';
import { soundEffects } from '@/lib/sound-effects';
import { voiceApi } from '@/lib/voice-api';
import { Button } from '@/components/ui/button';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  PhoneOff,
  Video,
  VideoOff,
  ScreenShare,
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

export interface CallControlsProps {
  children?: React.ReactNode;
  callId: string;
  mode?: 'audio' | 'video';
  className?: string;
}

export async function ensureCallVideoPermissions(callId: string): Promise<void> {
  const currentState = useCallStore.getState().state;
  if ('mode' in currentState && currentState.mode === 'video') {
    return;
  }
  await voiceApi.updateCallMode(callId, 'video');
  const latest = useCallStore.getState().state;
  if (
    latest.kind === 'connecting' ||
    latest.kind === 'active' ||
    latest.kind === 'reconnecting'
  ) {
    useCallStore.getState().setState({
      ...latest,
      mode: 'video',
    });
  }
}

export async function enableScreenShareSafely(localParticipant: {
  setScreenShareEnabled: (
    enabled: boolean,
    options?: { audio?: boolean }
  ) => Promise<unknown>;
}, next: boolean): Promise<boolean> {
  if (!next) {
    await localParticipant.setScreenShareEnabled(false);
    soundEffects.play('screen_share_off');
    return false;
  }
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Screen sharing is not supported in this browser.');
  }
  try {
    await localParticipant.setScreenShareEnabled(true, captureOptions(true));
    soundEffects.play('screen_share_on');
    return true;
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    if (errName === 'NotAllowedError' || errName === 'AbortError') {
      return false;
    }
    // Retry video-only if audio capture constraints were rejected
    await localParticipant.setScreenShareEnabled(true, captureOptions(false));
    soundEffects.play('screen_share_on');
    return true;
  }
}

export function CallControls({ callId, className, children }: CallControlsProps) {
  const {
    setMuted,
    isDeafened,
    setDeafened,
    reset,
  } = useCallStore();

  const {
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
    localParticipant,
  } = useLocalParticipant();

  const room = useRoomContext();
  const [isTogglingVideo, setIsTogglingVideo] = useState(false);
  const [isTogglingScreen, setIsTogglingScreen] = useState(false);

  const handleToggleMic = async () => {
    if (!localParticipant) return;
    const next = !isMicrophoneEnabled;
    try {
      await localParticipant.setMicrophoneEnabled(next);
      setMuted(!next);
      saveMute('call', !next);
      soundEffects.play(next ? 'unmute' : 'mute');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not toggle microphone';
      toast({
        variant: 'destructive',
        title: 'Microphone error',
        description: message,
      });
    }
  };

  const handleToggleSpeaker = () => {
    setDeafened(!isDeafened);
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
      const message = err instanceof Error ? err.message : 'Could not toggle camera';
      toast({
        variant: 'destructive',
        title: 'Camera error',
        description: message,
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
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
          throw new Error('Screen sharing is not supported in this browser.');
        }
        await ensureCallVideoPermissions(callId);
      }
      await enableScreenShareSafely(localParticipant, next);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not toggle screen share';
      toast({
        variant: 'destructive',
        title: 'Screen share error',
        description: message,
      });
    } finally {
      setIsTogglingScreen(false);
    }
  };

  const handleEndCall = async () => {
    try {
      await voiceApi.endCall(callId);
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

  return (
    <div className={cn('flex items-center justify-center gap-2 flex-wrap', className)}>
      {children}
      {/* Mic toggle */}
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

      {/* Camera toggle */}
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

      {/* Screen share toggle */}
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

      {/* Speaker toggle */}
      <Button
        type="button"
        variant={isDeafened ? 'secondary' : 'outline'}
        size="icon"
        className="w-11 h-11 rounded-full shadow-sm"
        onClick={handleToggleSpeaker}
        title={isDeafened ? 'Unmute speaker' : 'Mute speaker'}
        aria-label={isDeafened ? 'Unmute speaker' : 'Mute speaker'}
      >
        {isDeafened ? (
          <VolumeX className="w-5 h-5 text-destructive" />
        ) : (
          <Volume2 className="w-5 h-5 text-foreground" />
        )}
      </Button>

      {/* End call */}
      <Button
        type="button"
        variant="destructive"
        size="icon"
        className="w-11 h-11 rounded-full shadow-md hover:scale-105 transition-transform"
        onClick={handleEndCall}
        title="End call"
        aria-label="End call"
      >
        <PhoneOff className="w-6 h-6" />
      </Button>
    </div>
  );
}
