'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import '@livekit/components-styles';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useConnectionState,
  useTracks,
} from '@livekit/components-react';
import { ConnectionState, Track } from 'livekit-client';
import {
  Loader2,
  Maximize2,
  Minimize2,
  Monitor,
  PictureInPicture2,
  Radio,
  RotateCw,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { FollowButton } from '@/components/social/FollowButton';
import { resolveLivekitPublicUrl } from '@/lib/live-api';
import { cn } from '@/lib/utils';

interface LivePlayerProps {
  token: string | null;
  livekitUrl: string | null;
  streamEnded: boolean;
  hostId?: string;
  hostUsername?: string;
  hostName?: string | null;
  hostAvatarUrl?: string | null;
  isFollowingHost?: boolean;
  thumbnailUrl?: string | null;
  mutedAudio?: boolean;
  onToggleMuteAudio?: () => void;
  onDoubleTapHeart?: () => void;
  onTapStage?: () => void;
  showControls?: boolean;
}

interface ExtendedVideoElement extends HTMLVideoElement {
  webkitSupportsPresentationMode?: (mode: string) => boolean;
  webkitSetPresentationMode?: (mode: string) => void;
  webkitPresentationMode?: string;
}

function SubscriberStage({
  hostUsername,
  thumbnailUrl,
  mutedAudio,
  landscapeMode,
  stageRef,
  onPipSupportedChange,
  onRetryConnection,
}: {
  hostUsername?: string;
  thumbnailUrl?: string | null;
  mutedAudio: boolean;
  landscapeMode: boolean;
  stageRef: React.RefObject<HTMLDivElement>;
  onPipSupportedChange: (supported: boolean) => void;
  onRetryConnection: () => void;
}) {
  const connectionState = useConnectionState();
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: false },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: true }
  );

  const screenTrackRef = tracks.find(
    (t) => t.source === Track.Source.ScreenShare && Boolean(t.publication)
  );
  const cameraTrackRef = tracks.find(
    (t) => t.source === Track.Source.Camera && Boolean(t.publication)
  ) as import('@livekit/components-react').TrackReference | undefined;
  const primaryTrack = (screenTrackRef ?? cameraTrackRef) as
    | import('@livekit/components-react').TrackReference
    | undefined;

  useEffect(() => {
    const videoEl = stageRef.current?.querySelector('video') as ExtendedVideoElement | null;
    if (!videoEl) {
      onPipSupportedChange(
        typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled)
      );
      return;
    }
    videoEl.muted = mutedAudio;
    const supported =
      (typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled)) ||
      Boolean(videoEl.webkitSupportsPresentationMode?.('picture-in-picture'));
    onPipSupportedChange(supported);
  }, [primaryTrack, mutedAudio, stageRef, onPipSupportedChange]);

  const isReconnecting = connectionState === ConnectionState.Reconnecting;
  const isConnecting = connectionState === ConnectionState.Connecting;
  const isDisconnected = connectionState === ConnectionState.Disconnected;

  if (!primaryTrack) {
    let headline = `Waiting for ${hostUsername ? `@${hostUsername}` : 'broadcaster'} video feed...`;
    let subtitle = 'Connected to room. Video will appear once broadcaster publishes media.';
    if (isConnecting) {
      headline = 'Connecting to video stream...';
      subtitle = 'Establishing real-time media connection.';
    } else if (isReconnecting) {
      headline = 'Reconnecting to stream...';
      subtitle = 'Restoring connection automatically.';
    } else if (isDisconnected) {
      headline = 'Video connection interrupted';
      subtitle = 'Unable to maintain media connection. Tap Reconnect to try again.';
    }

    return (
      <div className="relative flex flex-col items-center justify-center h-full w-full text-center p-6 text-white/85 space-y-2.5 overflow-hidden">
        {thumbnailUrl && (
          <img
            src={thumbnailUrl}
            alt="Stream backdrop"
            className="absolute inset-0 w-full h-full object-cover opacity-25 blur-sm"
          />
        )}
        <div className="relative z-10 flex flex-col items-center space-y-2">
          {isConnecting || isReconnecting ? (
            <Loader2 className="w-9 h-9 text-amber-400 animate-spin" />
          ) : (
            <Radio className="w-10 h-10 text-red-500 animate-pulse" />
          )}
          <p className="text-sm font-semibold">{headline}</p>
          <p className="text-xs text-white/70 max-w-sm">{subtitle}</p>
          {isDisconnected && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation();
                onRetryConnection();
              }}
              className="mt-1"
              data-testid="live-player-reconnect-btn"
            >
              Reconnect
            </Button>
          )}
        </div>
      </div>
    );
  }

  const isSharingScreen = Boolean(screenTrackRef && primaryTrack?.source === Track.Source.ScreenShare);

  return (
    <div className="relative w-full h-full bg-zinc-950 flex items-center justify-center">
      <VideoTrack
        key={primaryTrack.publication?.trackSid || primaryTrack.source}
        trackRef={primaryTrack}
        className={cn(
          'w-full h-full',
          landscapeMode ? 'object-cover' : 'object-contain'
        )}
      />

      {isSharingScreen && (
        <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 px-2.5 py-1 text-[11px] font-medium text-white shadow">
          <Monitor className="w-3.5 h-3.5 text-sky-400" />
          <span>Screen share</span>
        </div>
      )}

      {isSharingScreen && cameraTrackRef && (
        <div
          data-testid="live-player-pip-cam"
          className="absolute bottom-14 left-3 sm:bottom-4 sm:left-4 z-20 w-24 sm:w-36 aspect-video rounded-xl overflow-hidden border border-white/25 bg-black shadow-2xl ring-1 ring-black/40"
        >
          <VideoTrack
            key={`pip-${cameraTrackRef.publication?.trackSid || 'cam'}`}
            trackRef={cameraTrackRef}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {!mutedAudio && <RoomAudioRenderer />}

      {isReconnecting && (
        <div
          data-testid="live-reconnecting-overlay"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/65 backdrop-blur-xs text-white gap-2"
        >
          <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
          <p className="text-sm font-semibold">Reconnecting...</p>
          <p className="text-xs text-white/75">Checking stream signal</p>
        </div>
      )}
    </div>
  );
}

export function LivePlayer({
  token,
  livekitUrl,
  streamEnded,
  hostId,
  hostUsername,
  hostName,
  hostAvatarUrl,
  isFollowingHost = false,
  thumbnailUrl,
  mutedAudio = false,
  onToggleMuteAudio,
  onDoubleTapHeart,
  onTapStage,
  showControls = true,
}: LivePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastTapMsRef = useRef(0);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [landscapeMode, setLandscapeMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);
  const [roomAttempt, setRoomAttempt] = useState(0);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleStageTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapMsRef.current < 280) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapMsRef.current = 0;
      onDoubleTapHeart?.();
      return;
    }
    lastTapMsRef.current = now;
    singleTapTimerRef.current = setTimeout(() => {
      onTapStage?.();
      singleTapTimerRef.current = null;
    }, 290);
  }, [onDoubleTapHeart, onTapStage]);

  const handlePictureInPicture = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const videoEl = containerRef.current?.querySelector('video') as ExtendedVideoElement | null;
    if (!videoEl) return;

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      if (typeof videoEl.requestPictureInPicture === 'function') {
        await videoEl.requestPictureInPicture();
        return;
      }
      if (videoEl.webkitSupportsPresentationMode?.('picture-in-picture')) {
        const nextMode =
          videoEl.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture';
        videoEl.webkitSetPresentationMode?.(nextMode);
      }
    } catch {
      // Browser may disallow PiP before video playback begins
    }
  };

  const handleToggleLandscape = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setLandscapeMode((v) => !v);
    try {
      const el = containerRef.current;
      if (el && !document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen().catch(() => {});
        const orientation = (
          screen as Screen & { orientation?: { lock?: (mode: string) => Promise<void> } }
        )?.orientation;
        orientation?.lock?.('landscape').catch(() => {});
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Fullscreen optional on iOS
    }
  };

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    };
  }, []);

  if (streamEnded) {
    const label = hostName || hostUsername || 'Broadcaster';
    return (
      <div
        data-testid="live-player-ended"
        className="w-full h-full min-h-[320px] lg:rounded-xl bg-zinc-950 lg:border flex flex-col items-center justify-center text-center p-8 text-white space-y-4"
      >
        <div className="relative">
          <Avatar className="w-16 h-16 border-2 border-white/25">
            <AvatarImage src={hostAvatarUrl || undefined} alt={label} />
            <AvatarFallback className="bg-zinc-800 text-lg font-bold">
              {label.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="absolute -bottom-1 -right-1 rounded-full bg-zinc-800 border border-zinc-700 p-1">
            <WifiOff className="w-3.5 h-3.5 text-zinc-400" />
          </span>
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Stream ended</h2>
          <p className="text-xs text-zinc-400 max-w-xs mx-auto">
            {hostUsername
              ? `Follow @${hostUsername} to see when they go live next.`
              : 'This broadcast has finished. Thanks for watching!'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {hostId && (
            <FollowButton userId={hostId} initialIsFollowing={isFollowingHost} size="sm" />
          )}
          <Button asChild size="sm" variant="secondary">
            <Link href="/live">Back to live</Link>
          </Button>
          {hostUsername && (
            <Button asChild size="sm" variant="outline" className="text-foreground">
              <Link href={`/profile/${encodeURIComponent(hostUsername)}`}>View profile</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="relative w-full h-full min-h-[320px] lg:rounded-xl overflow-hidden bg-zinc-950 lg:border flex flex-col items-center justify-center text-center p-8 text-zinc-200 space-y-2.5">
        {thumbnailUrl && (
          <img
            src={thumbnailUrl}
            alt="Loading stream"
            className="absolute inset-0 w-full h-full object-cover opacity-25 blur-sm"
          />
        )}
        <div className="relative z-10 flex flex-col items-center space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-red-500" />
          <p className="text-sm font-medium">Connecting to stream...</p>
        </div>
      </div>
    );
  }

  const serverUrl = resolveLivekitPublicUrl(livekitUrl);

  return (
    <div
      ref={containerRef}
      onClick={handleStageTap}
      data-testid="live-player"
      className="group relative w-full h-full min-h-[260px] lg:rounded-2xl overflow-hidden bg-zinc-950 lg:border lg:border-border/70 lg:shadow-xl select-none"
    >
      <LiveKitRoom
        key={roomAttempt}
        serverUrl={serverUrl}
        token={token}
        connect={true}
        audio={false}
        video={false}
        className="w-full h-full"
      >
        <SubscriberStage
          hostUsername={hostUsername}
          thumbnailUrl={thumbnailUrl}
          mutedAudio={mutedAudio}
          landscapeMode={landscapeMode}
          stageRef={containerRef}
          onPipSupportedChange={setPipSupported}
          onRetryConnection={() => setRoomAttempt((n) => n + 1)}
        />
      </LiveKitRoom>

      {/* Corner player controls overlay with subtle gradient scrim */}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/25 to-transparent transition-opacity duration-200 z-10',
          showControls ? 'opacity-100' : 'opacity-0 lg:group-hover:opacity-100'
        )}
      />
      <div
        className={cn(
          'absolute bottom-3 right-3 z-20 flex items-center gap-1.5 transition-opacity duration-200',
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none lg:group-hover:opacity-100 lg:group-hover:pointer-events-auto'
        )}
      >
        {onToggleMuteAudio && (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMuteAudio();
            }}
            className="h-8 w-8 rounded-full bg-black/65 backdrop-blur-md hover:bg-black/85 text-white border border-white/15 shadow"
            aria-label={mutedAudio ? 'Unmute stream audio' : 'Mute stream audio'}
            data-testid="live-mute-audio-btn"
          >
            {mutedAudio ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </Button>
        )}

        {pipSupported && (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            onClick={handlePictureInPicture}
            className="h-8 w-8 rounded-full bg-black/65 backdrop-blur-md hover:bg-black/85 text-white border border-white/15 shadow"
            aria-label="Picture in Picture"
            data-testid="live-pip-btn"
          >
            <PictureInPicture2 className="w-4 h-4" />
          </Button>
        )}

        <Button
          type="button"
          size="icon"
          variant="secondary"
          onClick={handleToggleLandscape}
          className="h-8 w-8 rounded-full bg-black/65 backdrop-blur-md hover:bg-black/85 text-white border border-white/15 shadow lg:hidden"
          aria-label="Toggle landscape fill"
          data-testid="live-landscape-btn"
        >
          {landscapeMode ? <Minimize2 className="w-4 h-4" /> : <RotateCw className="w-4 h-4" />}
        </Button>

        <Button
          type="button"
          size="icon"
          variant="secondary"
          onClick={handleToggleLandscape}
          className="hidden lg:inline-flex h-8 w-8 rounded-full bg-black/65 backdrop-blur-md hover:bg-black/85 text-white border border-white/15 shadow"
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          data-testid="live-fullscreen-btn"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  );
}
