'use client';

import * as React from 'react';
import { Volume2, VolumeX, Play, RotateCcw, AlertCircle, Loader2 } from 'lucide-react';
import { BlurhashCanvas } from '@/components/social/blurhash-image';
import { cn, normalizeStorageUrl } from '@/lib/utils';

interface VideoPlayerProps {
  reelId: string;
  videoUrl: string;
  thumbnailUrl?: string | null;
  blurhash?: string | null;
  isActive: boolean;
  shouldLoad: boolean;
  preloadMode?: 'auto' | 'metadata';
  isMuted: boolean;
  onToggleMute: () => void;
  onPrevReel?: () => void;
  onNextReel?: () => void;
  onDoubleTapLike?: () => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onUserPauseChange?: (paused: boolean) => void;
  onLoopComplete?: () => void;
  className?: string;
}

const PROGRESS_IDLE_MS = 2000;

export function VideoPlayer({
  reelId,
  videoUrl,
  thumbnailUrl,
  blurhash,
  isActive,
  shouldLoad,
  preloadMode = 'metadata',
  isMuted,
  onToggleMute,
  onPrevReel,
  onNextReel,
  onDoubleTapLike,
  onProgress,
  onUserPauseChange,
  onLoopComplete,
  className,
}: VideoPlayerProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const prevTimeRef = React.useRef(0);
  const lastTapRef = React.useRef<{ time: number; timer: ReturnType<typeof setTimeout> | null }>({
    time: 0,
    timer: null,
  });
  const idleTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRestoredPosRef = React.useRef(false);

  const [userPaused, setUserPaused] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isReady, setIsReady] = React.useState(false);
  const [isBuffering, setIsBuffering] = React.useState(false);
  const [hasError, setHasError] = React.useState(false);
  const [progressPct, setProgressPct] = React.useState(0);
  const [controlsVisible, setControlsVisible] = React.useState(true);

  const normalizedVideoUrl = React.useMemo(() => normalizeStorageUrl(videoUrl), [videoUrl]);
  const normalizedPosterUrl = React.useMemo(
    () => (thumbnailUrl ? normalizeStorageUrl(thumbnailUrl) : undefined),
    [thumbnailUrl]
  );

  const bumpControlsTimer = React.useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, PROGRESS_IDLE_MS);
  }, []);

  React.useEffect(() => {
    hasRestoredPosRef.current = false;
    setIsReady(false);
    setHasError(false);
    setIsBuffering(false);
  }, [reelId]);

  React.useEffect(() => {
    if (isActive) {
      bumpControlsTimer();
    } else {
      setUserPaused(false);
      onUserPauseChange?.(false);
      setIsBuffering(false);
      prevTimeRef.current = 0;
    }
  }, [isActive, onUserPauseChange, bumpControlsTimer]);

  React.useEffect(() => {
    const tapState = lastTapRef.current;
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      if (tapState.timer) clearTimeout(tapState.timer);
    };
  }, []);

  React.useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    el.muted = isMuted;

    if (isActive && shouldLoad && !userPaused && !hasError) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (!el.muted) {
            el.muted = true;
            el.play().catch(() => {});
          }
        });
      }
    } else {
      el.pause();
    }
  }, [isActive, shouldLoad, userPaused, isMuted, hasError]);

  const togglePlayPause = React.useCallback(() => {
    if (hasError) return;
    const el = videoRef.current;
    if (!el) return;
    bumpControlsTimer();

    if (el.paused) {
      setUserPaused(false);
      onUserPauseChange?.(false);
      el.play().catch(() => {});
    } else {
      setUserPaused(true);
      onUserPauseChange?.(true);
      el.pause();
    }
  }, [hasError, onUserPauseChange, bumpControlsTimer]);

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (hasError) return;
    bumpControlsTimer();

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;

    if (relX < 0.25 && onPrevReel) {
      onPrevReel();
      return;
    }
    if (relX > 0.75 && onNextReel) {
      onNextReel();
      return;
    }

    const now = Date.now();
    if (now - lastTapRef.current.time < 260) {
      if (lastTapRef.current.timer) {
        clearTimeout(lastTapRef.current.timer);
        lastTapRef.current.timer = null;
      }
      lastTapRef.current.time = 0;
      onDoubleTapLike?.();
      return;
    }

    lastTapRef.current.time = now;
    if (lastTapRef.current.timer) clearTimeout(lastTapRef.current.timer);
    lastTapRef.current.timer = setTimeout(() => {
      lastTapRef.current.timer = null;
      togglePlayPause();
    }, 240);
  };

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    setHasError(false);
    setIsReady(false);
    setUserPaused(false);
    const el = videoRef.current;
    if (el) {
      el.load();
      if (isActive) {
        el.play().catch(() => {});
      }
    }
  };

  return (
    <div
      className={cn('relative w-full h-full bg-black select-none overflow-hidden', className)}
      onClick={handleSurfaceClick}
      onMouseMove={bumpControlsTimer}
      onTouchStart={bumpControlsTimer}
    >
      {/* Blurhash + thumbnail poster visible immediately until video buffers */}
      {!isReady && (
        <div className="absolute inset-0 z-0 pointer-events-none">
          {blurhash && <BlurhashCanvas hash={blurhash} className="w-full h-full scale-110 blur-sm" />}
          {normalizedPosterUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={normalizedPosterUrl}
              alt="Reel thumbnail"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
        </div>
      )}

      <video
        ref={videoRef}
        src={shouldLoad ? normalizedVideoUrl : undefined}
        poster={normalizedPosterUrl}
        preload={preloadMode}
        playsInline
        loop
        muted={isMuted}
        onLoadedMetadata={(e) => {
          if (hasRestoredPosRef.current) return;
          hasRestoredPosRef.current = true;
          try {
            const saved = sessionStorage.getItem(`nebron:reel_pos_${reelId}`);
            const pos = saved ? Number.parseFloat(saved) : 0;
            const dur = e.currentTarget.duration;
            if (Number.isFinite(pos) && pos > 0.5 && Number.isFinite(dur) && pos < dur - 0.5) {
              e.currentTarget.currentTime = pos;
            }
          } catch {
            // ignore storage errors
          }
        }}
        onCanPlay={() => {
          setIsReady(true);
          setIsBuffering(false);
        }}
        onWaiting={() => {
          if (isActive && !userPaused) {
            setIsBuffering(true);
          }
        }}
        onPlaying={() => {
          setIsReady(true);
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          try {
            const el = videoRef.current;
            if (el && Number.isFinite(el.currentTime)) {
              sessionStorage.setItem(`nebron:reel_pos_${reelId}`, String(el.currentTime));
            }
          } catch {
            // ignore
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
          if (dur > 0) {
            setProgressPct(Math.min(100, Math.round((el.currentTime / dur) * 100)));
          }
          try {
            sessionStorage.setItem(`nebron:reel_pos_${reelId}`, String(el.currentTime));
          } catch {
            // ignore
          }
          if (prevTimeRef.current > 2 && el.currentTime < 1 && prevTimeRef.current - el.currentTime > 1.5) {
            onLoopComplete?.();
          }
          prevTimeRef.current = el.currentTime;
          onProgress?.(el.currentTime, dur);
        }}
        onEnded={() => onLoopComplete?.()}
        onError={() => {
          if (shouldLoad) {
            setHasError(true);
            setIsBuffering(false);
          }
        }}
        data-testid="reel-video-player"
        data-playing={String(isPlaying && isActive)}
        className={cn(
          'relative z-0 w-full h-full object-cover transition-opacity duration-300',
          isReady ? 'opacity-100' : 'opacity-0'
        )}
      />

      {/* Mute / Unmute toggle button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          bumpControlsTimer();
          onToggleMute();
        }}
        data-testid="reel-mute-toggle"
        aria-label={isMuted ? 'Unmute video' : 'Mute video'}
        className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors backdrop-blur-sm"
      >
        {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
      </button>

      {/* Buffering spinner (only after playback started or user tapped play and it stalls) */}
      {isActive && isReady && !userPaused && !hasError && isBuffering && (
        <div
          data-testid="reel-buffering-spinner"
          className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
        >
          <div className="p-3 rounded-full bg-black/50 text-white backdrop-blur-sm">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        </div>
      )}

      {/* Paused overlay indicator */}
      {isActive && userPaused && !hasError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="p-4 rounded-full bg-black/50 text-white backdrop-blur-sm">
            <Play className="w-10 h-10 fill-white" />
          </div>
        </div>
      )}

      {/* Thin progress bar fading out after 2s idle */}
      {!hasError && (
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 z-30 transition-opacity duration-300',
            controlsVisible ? 'opacity-100' : 'opacity-0'
          )}
        >
          <progress
            value={progressPct}
            max={100}
            aria-label="Playback progress"
            className="block w-full h-1 appearance-none bg-white/25 overflow-hidden [&::-webkit-progress-bar]:bg-white/25 [&::-webkit-progress-value]:bg-white [&::-moz-progress-bar]:bg-white"
          />
        </div>
      )}

      {/* Error / preload failure fallback overlay */}
      {hasError && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/75 text-white p-6 text-center gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          <AlertCircle className="w-10 h-10 text-destructive" />
          <p className="text-sm font-medium">Could not load video</p>
          <button
            type="button"
            onClick={handleRetry}
            data-testid="reel-retry-btn"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-xs font-semibold hover:bg-white/90 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
