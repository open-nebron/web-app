'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Heart,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Radio,
  Server,
  Square,
  SwitchCamera,
  WifiOff,
} from 'lucide-react';
import { LiveKitRoom, useLocalParticipant, useRoomContext, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from '@/components/ui/use-toast';
import { LiveChat } from '@/components/live/live-chat';
import { ViewerCountBadge } from '@/components/live/viewer-count-badge';
import { RtmpCredentialsPanel } from '@/components/live/rtmp-credentials-panel';
import { HeartAnimation } from '@/components/live/heart-animation';
import { EndStreamConfirmModal } from '@/components/live/live-host-modals';
import { useWsEvent } from '@/hooks/use-ws';
import {
  resolveLivekitPublicUrl,
  type CreateLiveStreamResponse,
  type LiveChatMessageDTO,
  type LiveRecentViewerSummary,
  type LiveStreamIngestType,
} from '@/lib/live-api';
import { cn } from '@/lib/utils';

interface HostMediaSyncProps {
  micMuted: boolean;
  camMuted: boolean;
  selectedCameraId?: string;
  screenTrack: MediaStreamTrack | null;
  cameraTrack: MediaStreamTrack | null;
  videoPreviewRef: React.RefObject<HTMLVideoElement>;
}

function HostLiveKitSync({
  micMuted,
  camMuted,
  selectedCameraId,
  screenTrack,
  cameraTrack,
  videoPreviewRef,
}: HostMediaSyncProps) {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const cameraTracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });

  useEffect(() => {
    localParticipant.setMicrophoneEnabled(!micMuted).catch(() => {});
  }, [localParticipant, micMuted]);

  useEffect(() => {
    if (screenTrack) return;
    localParticipant.setCameraEnabled(!camMuted).catch(() => {});
  }, [localParticipant, camMuted, screenTrack]);

  useEffect(() => {
    if (!selectedCameraId || screenTrack || camMuted) return;
    room?.switchActiveDevice?.('videoinput', selectedCameraId).catch(() => {});
  }, [room, selectedCameraId, screenTrack, camMuted]);

  useEffect(() => {
    const syncScreen = async () => {
      if (screenTrack) {
        try {
          await localParticipant.publishTrack(screenTrack, {
            source: Track.Source.ScreenShare,
            name: 'screen',
          });
        } catch {
          // Ignore duplicate publish error
        }
      } else {
        const pub = localParticipant.getTrackPublication(Track.Source.ScreenShare);
        if (pub?.track) {
          await localParticipant.unpublishTrack(pub.track).catch(() => {});
        }
      }
    };
    syncScreen();
  }, [localParticipant, screenTrack]);

  useEffect(() => {
    const el = videoPreviewRef.current;
    if (!el) return;
    if (screenTrack) {
      el.srcObject = new MediaStream([screenTrack]);
      el.play().catch(() => {});
      return;
    }
    if (cameraTrack) {
      el.srcObject = new MediaStream([cameraTrack]);
      el.play().catch(() => {});
      return;
    }
    const localVideoTrack = cameraTracks.find(
      (t) => t.participant.isLocal && t.publication?.track?.kind === 'video'
    )?.publication?.track;
    if (localVideoTrack) {
      localVideoTrack.attach(el);
      return () => {
        localVideoTrack.detach(el);
      };
    }
  }, [cameraTracks, cameraTrack, screenTrack, videoPreviewRef]);

  return null;
}

export interface LiveHostDashboardProps {
  stream: CreateLiveStreamResponse;
  title: string;
  ingestType: LiveStreamIngestType;
  userId: string;
  useLivekitFallbackRoom: boolean;
  mirrored: boolean;
  selectedCameraId?: string;
  micMuted: boolean;
  camMuted: boolean;
  canFlipCamera: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onFlipCamera: () => void;
  viewerCount: number;
  elapsedSeconds: number;
  ingressConnected: boolean;
  recentViewers: LiveRecentViewerSummary[];
  initialHeartsCount: number;
  initialTopSupporter: (LiveRecentViewerSummary & { hearts: number }) | null;
  videoPreviewRef: React.RefObject<HTMLVideoElement>;
  activeMediaStream: MediaStream | null;
  onReplaceWhipVideoTrack?: (track: MediaStreamTrack | null) => void;
  onRequestEnd: () => Promise<void>;
  ending: boolean;
}

export function LiveHostDashboard({
  stream,
  title,
  ingestType,
  userId,
  useLivekitFallbackRoom,
  mirrored,
  selectedCameraId,
  micMuted,
  camMuted,
  canFlipCamera,
  onToggleMic,
  onToggleCam,
  onFlipCamera,
  viewerCount,
  elapsedSeconds,
  ingressConnected,
  recentViewers,
  initialHeartsCount,
  initialTopSupporter,
  videoPreviewRef,
  activeMediaStream,
  onReplaceWhipVideoTrack,
  onRequestEnd,
  ending,
}: LiveHostDashboardProps) {
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [pinnedMessage, setPinnedMessage] = useState<LiveChatMessageDTO | null>(null);
  const [heartsCount, setHeartsCount] = useState(initialHeartsCount);
  const [topSupporter, setTopSupporter] = useState(initialTopSupporter);
  const [screenTrack, setScreenTrack] = useState<MediaStreamTrack | null>(null);
  const [backgroundedWarning, setBackgroundedWarning] = useState(false);
  const batteryWarnedRef = useRef(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    setHeartsCount((prev) => Math.max(prev, initialHeartsCount));
  }, [initialHeartsCount]);

  useEffect(() => {
    if (initialTopSupporter) {
      setTopSupporter(initialTopSupporter);
    }
  }, [initialTopSupporter]);

  useWsEvent('live.heart', (raw: unknown) => {
    const p = (raw as { payload?: any })?.payload ?? (raw as any);
    if (p?.streamId === stream.id) {
      const increment = Math.max(1, Number(p.count) || 1);
      setHeartsCount((c) => c + increment);
    }
  });

  // Screen wake lock while broadcasting
  useEffect(() => {
    let active = true;
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && navigator.wakeLock?.request) {
          const sentinel = await navigator.wakeLock.request('screen');
          if (active) {
            wakeLockRef.current = sentinel;
          } else {
            await sentinel.release().catch(() => {});
          }
        }
      } catch {
        // Wake lock may be denied in non-gesture or unsupported browsers
      }
    };
    requestWakeLock();

    return () => {
      active = false;
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, []);

  // Battery warning (<20%)
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener: (ev: string, fn: () => void) => void;
        removeEventListener: (ev: string, fn: () => void) => void;
      }>;
    };
    if (typeof nav.getBattery === 'function') {
      nav
        .getBattery()
        .then((bat) => {
          const checkBattery = () => {
            if (!bat.charging && bat.level < 0.2 && !batteryWarnedRef.current) {
              batteryWarnedRef.current = true;
              toast({
                variant: 'destructive',
                title: 'Low battery',
                description: `Battery is at ${Math.round(bat.level * 100)}%. Plug in your device to avoid dropping your stream.`,
              });
            }
          };
          checkBattery();
          bat.addEventListener('levelchange', checkBattery);
          cleanup = () => bat.removeEventListener('levelchange', checkBattery);
        })
        .catch(() => {});
    }
    return () => cleanup?.();
  }, []);

  // Background stream visibility warning
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        setBackgroundedWarning(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const stopScreenShare = useCallback(() => {
    setScreenTrack((prev) => {
      if (prev) {
        try {
          prev.stop();
        } catch {
          // ignore
        }
      }
      return null;
    });
  }, []);

  const handleToggleScreenShare = async () => {
    if (screenTrack) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast({
        variant: 'destructive',
        title: 'Screen sharing unavailable',
        description: 'This browser does not support screen capture.',
      });
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const vTrack = display.getVideoTracks()[0];
      if (!vTrack) return;
      vTrack.onended = () => stopScreenShare();
      setScreenTrack(vTrack);
      toast({ title: 'Screen share started' });
    } catch {
      // Host cancelled display picker
    }
  };

  useEffect(() => {
    return () => {
      stopScreenShare();
    };
  }, [stopScreenShare]);

  // Sync camera or screen track to preview element & optional direct WHIP sender
  useEffect(() => {
    if (useLivekitFallbackRoom) return;
    onReplaceWhipVideoTrack?.(screenTrack ?? activeMediaStream?.getVideoTracks()[0] ?? null);
    const el = videoPreviewRef.current;
    if (!el) return;
    if (screenTrack) {
      el.srcObject = new MediaStream([screenTrack]);
      el.play().catch(() => {});
      return;
    }
    if (activeMediaStream) {
      el.srcObject = activeMediaStream;
      el.play().catch(() => {});
    }
  }, [activeMediaStream, screenTrack, useLivekitFallbackRoom, videoPreviewRef, onReplaceWhipVideoTrack]);

  const formatTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  const durationLabel = elapsedSeconds < 60 ? 'Just started' : formatTimer(elapsedSeconds);
  const cameraTrack = activeMediaStream?.getVideoTracks()[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-40 h-[100dvh] bg-zinc-950 pb-[env(safe-area-inset-bottom)] lg:static lg:h-auto lg:pb-0 lg:z-auto lg:bg-transparent flex flex-col lg:grid lg:grid-cols-3 lg:gap-4"
      data-testid="host-live-dashboard"
    >
      <div className="relative flex-1 min-h-0 lg:flex-initial lg:col-span-2 flex flex-col justify-between lg:justify-start lg:space-y-4 overflow-hidden">
        {backgroundedWarning && (
          <div className="mx-3 mt-2 lg:mx-0 lg:mt-0 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-200 lg:text-amber-600 dark:lg:text-amber-300 z-20">
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Your stream will continue in the background, but you won&apos;t see live chat.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-7 text-[11px] px-2.5"
                onClick={() => setConfirmEndOpen(true)}
              >
                End stream
              </Button>
              <button
                type="button"
                onClick={() => setBackgroundedWarning(false)}
                className="text-[11px] underline opacity-80 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Video stage */}
        <div className="relative flex-1 min-h-[260px] lg:min-h-0 lg:flex-initial lg:aspect-video lg:rounded-2xl overflow-hidden bg-zinc-950 lg:border lg:border-border/70 lg:shadow-xl">
          {ingestType === 'whip' ? (
            <video
              ref={videoPreviewRef}
              autoPlay
              muted
              playsInline
              className={cn(
                'absolute inset-0 w-full h-full',
                screenTrack ? 'object-contain' : 'object-cover',
                mirrored && !screenTrack && '-scale-x-100'
              )}
              data-testid="host-video-preview"
            />
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-white/85 space-y-2 p-6 text-center">
              <Server className="w-10 h-10 text-emerald-400" />
              <p className="text-sm font-semibold">
                {ingressConnected ? 'OBS RTMP Broadcast Connected' : 'Waiting for OBS Stream Data'}
              </p>
              <p className="text-xs text-white/65 max-w-md truncate">{title}</p>
            </div>
          )}

          {/* Top HUD bar */}
          <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 pointer-events-none">
            <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold uppercase text-white shadow">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                LIVE
              </span>
              <span
                className="rounded-full bg-black/75 text-white px-2.5 py-1 text-xs font-medium tabular-nums"
                data-testid="host-duration-badge"
              >
                {durationLabel}
              </span>
              {screenTrack && (
                <span className="rounded-full bg-primary/90 text-primary-foreground px-2.5 py-1 text-[11px] font-semibold">
                  Sharing screen
                </span>
              )}
            </div>

            <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
              <div className="flex items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-black/70 text-white px-2.5 py-1 text-xs font-semibold tabular-nums"
                  data-testid="host-hearts-count"
                >
                  <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                  {heartsCount.toLocaleString()}
                </span>
                <ViewerCountBadge count={viewerCount} />
              </div>

              {recentViewers.length > 0 && (
                <div
                  className="flex items-center -space-x-1.5 bg-black/55 rounded-full px-1.5 py-1"
                  data-testid="host-recent-viewers"
                >
                  {recentViewers.slice(0, 5).map((rv) => (
                    <Avatar key={rv.userId} className="w-5 h-5 border border-black">
                      <AvatarImage src={rv.avatarUrl || undefined} alt={rv.username} />
                      <AvatarFallback className="text-[9px] bg-zinc-800 text-white">
                        {rv.username.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ))}
                </div>
              )}

              {topSupporter && (
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-black/70 text-amber-300 px-2 py-0.5 text-[10px] font-semibold"
                  data-testid="host-top-supporter"
                >
                  <Award className="w-3 h-3" />@{topSupporter.username} ({topSupporter.hearts})
                </span>
              )}
            </div>
          </div>

          <HeartAnimation streamId={stream.id} showButton={false} />
        </div>

        {useLivekitFallbackRoom && stream.token && (
          <div className="hidden" aria-hidden="true">
            <LiveKitRoom
              serverUrl={resolveLivekitPublicUrl(stream.livekitUrl)}
              token={stream.token}
              connect={true}
              audio={!micMuted}
              video={!camMuted}
            >
              <HostLiveKitSync
                micMuted={micMuted}
                camMuted={camMuted}
                selectedCameraId={selectedCameraId}
                screenTrack={screenTrack}
                cameraTrack={cameraTrack}
                videoPreviewRef={videoPreviewRef}
              />
            </LiveKitRoom>
          </div>
        )}

        {/* Controls Bar */}
        <div className="bg-black/85 lg:bg-card/95 backdrop-blur lg:border lg:border-border/70 lg:rounded-2xl lg:shadow-sm px-3.5 py-3 pb-4 lg:pb-3 flex items-center justify-between gap-2 z-20 shrink-0">
          {ingestType === 'whip' ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant={micMuted ? 'destructive' : 'secondary'}
                size="sm"
                onClick={onToggleMic}
                className="h-10 lg:h-9 px-3 rounded-full gap-1.5"
                data-testid="host-toggle-mic-btn"
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span className="hidden sm:inline">{micMuted ? 'Unmute' : 'Mic'}</span>
              </Button>
              <Button
                type="button"
                variant={camMuted ? 'destructive' : 'secondary'}
                size="sm"
                onClick={onToggleCam}
                disabled={Boolean(screenTrack)}
                className="h-10 lg:h-9 px-3 rounded-full gap-1.5"
                data-testid="host-toggle-cam-btn"
              >
                {camMuted ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                <span className="hidden sm:inline">{camMuted ? 'Cam Off' : 'Camera'}</span>
              </Button>
              {canFlipCamera && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onFlipCamera}
                  disabled={Boolean(screenTrack)}
                  className="h-10 lg:h-9 px-3 rounded-full gap-1.5"
                  data-testid="host-flip-cam-btn"
                  aria-label="Flip camera"
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span className="hidden md:inline">Flip</span>
                </Button>
              )}
              <Button
                type="button"
                variant={screenTrack ? 'default' : 'secondary'}
                size="sm"
                onClick={handleToggleScreenShare}
                className="h-10 lg:h-9 px-3 rounded-full gap-1.5"
                data-testid="host-share-screen-btn"
              >
                {screenTrack ? (
                  <MonitorOff className="w-4 h-4" />
                ) : (
                  <MonitorUp className="w-4 h-4" />
                )}
                <span className="hidden md:inline">
                  {screenTrack ? 'Stop Share' : 'Share Screen'}
                </span>
              </Button>
            </div>
          ) : (
            <div className="text-xs text-white/75 lg:text-muted-foreground truncate">
              Watch URL:{' '}
              <Link href={`/live/${stream.id}`} className="text-primary underline">
                /live/{stream.id}
              </Link>
            </div>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMobileChatOpen((v) => !v)}
              className="lg:hidden h-10 px-2.5 gap-1"
              data-testid="mobile-chat-toggle-btn"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Chat</span>
              {mobileChatOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </Button>

            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setConfirmEndOpen(true)}
              disabled={ending}
              className="h-10 lg:h-9 px-4 rounded-full gap-1.5 font-semibold"
              data-testid="end-stream-btn"
            >
              {ending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Square className="w-3.5 h-3.5 fill-current" />
              )}
              <span>End</span>
              <span className="hidden sm:inline">Stream</span>
            </Button>
          </div>
        </div>

        {stream.ingestType === 'rtmp' && stream.rtmpUrl && stream.streamKey && (
          <div className="hidden lg:block">
            <RtmpCredentialsPanel
              rtmpUrl={stream.rtmpUrl}
              streamKey={stream.streamKey}
              ingressConnected={ingressConnected}
            />
          </div>
        )}
      </div>

      {/* Desktop Right Chat Sidebar */}
      <div className="hidden lg:block lg:h-[min(calc(100vh-8rem),46rem)]">
        <LiveChat
          streamId={stream.id}
          hostId={userId}
          isHost
          pinnedMessage={pinnedMessage}
          onPinMessage={setPinnedMessage}
        />
      </div>

      {/* Mobile Bottom Sheet Chat Drawer */}
      {mobileChatOpen && (
        <div
          className="lg:hidden fixed inset-x-0 bottom-16 z-30 h-[52vh] px-2 pb-2"
          data-testid="mobile-host-chat-sheet"
        >
          <LiveChat
            streamId={stream.id}
            hostId={userId}
            isHost
            pinnedMessage={pinnedMessage}
            onPinMessage={setPinnedMessage}
            className="shadow-2xl"
          />
        </div>
      )}

      <EndStreamConfirmModal
        open={confirmEndOpen}
        onOpenChange={setConfirmEndOpen}
        viewerCount={viewerCount}
        ending={ending}
        onConfirmEnd={async () => {
          setConfirmEndOpen(false);
          await onRequestEnd();
        }}
      />
    </div>
  );
}
