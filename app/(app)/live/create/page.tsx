'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import '@livekit/components-styles';
import {
  Camera,
  CheckCircle2,
  FlipHorizontal2,
  Gamepad2,
  Globe,
  GraduationCap,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  Mic,
  MicOff,
  Music,
  Radio,
  RefreshCw,
  Server,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { RtmpCredentialsPanel } from '@/components/live/rtmp-credentials-panel';
import { LiveHostDashboard } from '@/components/live/live-host-dashboard';
import {
  GoLiveCountdownOverlay,
  GoLiveErrorModal,
  PostStreamSummaryModal,
  PreflightConfirmModal,
  StreamReconnectModal,
} from '@/components/live/live-host-modals';
import {
  connectWhipBroadcast,
  liveApi,
  type CreateLiveStreamResponse,
  type WhipBroadcastHandle,
  type LiveRecentViewerSummary,
  type LiveStreamAudience,
  type LiveStreamCategory,
  type LiveStreamIngestType,
  type LiveStreamSummaryStats,
} from '@/lib/live-api';
import { useAuthStore } from '@/lib/auth-store';
import { useLiveStore } from '@/lib/live-store';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { triggerHaptic } from '@/lib/haptics';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

const CATEGORY_OPTIONS: Array<{
  value: LiveStreamCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'talk', label: 'Talk & Just Chatting', Icon: MessageCircle },
  { value: 'gaming', label: 'Gaming', Icon: Gamepad2 },
  { value: 'music', label: 'Music & Audio', Icon: Music },
  { value: 'education', label: 'Education & Study', Icon: GraduationCap },
  { value: 'other', label: 'Other Creative', Icon: Sparkles },
];

const METER_THRESHOLDS = [4, 8, 14, 20, 28, 36, 46, 58, 70, 82, 92, 98];

function renderFallbackThumbnail(title: string, category: LiveStreamCategory): string {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 480, 270);
  grad.addColorStop(0, '#18181b');
  grad.addColorStop(1, '#3f3f46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 480, 270);

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(24, 24, 64, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('LIVE', 40, 40);

  ctx.fillStyle = '#e4e4e7';
  ctx.font = '14px sans-serif';
  ctx.fillText(category.toUpperCase(), 24, 195);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText((title || 'Nebron Live Broadcast').slice(0, 32), 24, 228);

  return canvas.toDataURL('image/jpeg', 0.8);
}

export default function GoLiveCreatePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { subscribeLive, unsubscribeLive } = useWsClient();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<LiveStreamCategory>('talk');
  const [audience, setAudience] = useState<LiveStreamAudience>('everyone');
  const [ingestType, setIngestType] = useState<LiveStreamIngestType>('whip');
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [customThumbSet, setCustomThumbSet] = useState(false);

  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [mirrored, setMirrored] = useState(true);
  const [micLevel, setMicLevel] = useState(0);

  const [createdStream, setCreatedStream] = useState<CreateLiveStreamResponse | null>(null);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [testNotification, setTestNotification] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [goLiveError, setGoLiveError] = useState<string | null>(null);

  const [isLive, setIsLive] = useState(false);
  const [ending, setEnding] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [ingressConnected, setIngressConnected] = useState(false);
  const [hostUsername, setHostUsername] = useState<string | null>(null);
  const [recentViewers, setRecentViewers] = useState<LiveRecentViewerSummary[]>([]);
  const [summaryStats, setSummaryStats] = useState<LiveStreamSummaryStats | null>(null);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [reconnectOpen, setReconnectOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const [micMuted, setMicMuted] = useState(false);
  const [camMuted, setCamMuted] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [useLivekitFallbackRoom, setUseLivekitFallbackRoom] = useState(false);
  const [activeMediaStream, setActiveMediaStream] = useState<MediaStream | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const localMediaRef = useRef<MediaStream | null>(null);
  const whipDisconnectRef = useRef<WhipBroadcastHandle | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);
  const micMutedRef = useRef(micMuted);
  const recoveryCheckedRef = useRef(false);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  const userId = user?.userId ?? '';

  // Recover an already-live broadcast if the host refreshes or navigates back to /live/create
  useEffect(() => {
    if (!userId || createdStream || isLive || recoveryCheckedRef.current) return;
    recoveryCheckedRef.current = true;
    let active = true;
    liveApi
      .listUserStreams(userId, 5)
      .then((list) => {
        if (!active) return;
        const ongoing = list.find((s) => s.status === 'live' || s.status === 'scheduled');
        if (!ongoing) return;
        setTitle(ongoing.title);
        setCategory(ongoing.category);
        setIngestType(ongoing.ingestType);
        if (ongoing.thumbnailUrl) {
          setThumbnailUrl(ongoing.thumbnailUrl);
          setCustomThumbSet(true);
        }
        setViewerCount(ongoing.viewerCount);
        setIngressConnected(Boolean(ongoing.ingressConnected));
        if (ongoing.host?.username) setHostUsername(ongoing.host.username);
        setStartedAtMs(ongoing.startedAt ? new Date(ongoing.startedAt).getTime() : Date.now());
        setCreatedStream({
          id: ongoing.id,
          roomName: ongoing.roomName,
          ingestType: ongoing.ingestType,
        });
        setIsLive(true);
        toast({
          title: 'Resumed active stream',
          description: 'Manage your ongoing broadcast or click End to stop it.',
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId, createdStream, isLive]);

  const capturePreviewThumbnail = useCallback(() => {
    if (customThumbSet) return;
    const video = videoPreviewRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 270;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        setThumbnailUrl(canvas.toDataURL('image/jpeg', 0.78));
        return;
      }
    }
    setThumbnailUrl(renderFallbackThumbnail(title, category));
  }, [customThumbSet, title, category]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefill = new URLSearchParams(window.location.search).get('title');
    if (prefill && !title) {
      setTitle(prefill.slice(0, 100));
    }
    // Run once on mount to capture optional ?title= prefill
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!customThumbSet && (!thumbnailUrl || ingestType === 'rtmp')) {
      setThumbnailUrl(renderFallbackThumbnail(title, category));
    }
  }, [title, category, ingestType, customThumbSet, thumbnailUrl]);

  // Enumerate cameras for dropdown & flip control
  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setCameras(videoInputs);
      if (videoInputs.length > 0 && !selectedCameraId) {
        setSelectedCameraId(videoInputs[0].deviceId);
      }
    } catch {
      // Ignore enumerate failure
    }
  }, [selectedCameraId]);

  // Acquire browser preview for WHIP mode & drive mic level meter
  useEffect(() => {
    if (ingestType !== 'whip' || useLivekitFallbackRoom) return;

    let cancelled = false;
    let analyserTimer: ReturnType<typeof setInterval> | null = null;
    let audioCtx: AudioContext | null = null;
    setCamError(null);

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({
          video: selectedCameraId ? { deviceId: { exact: selectedCameraId } } : true,
          audio: true,
        })
        .then((ms) => {
          if (cancelled) {
            ms.getTracks().forEach((t) => t.stop());
            return;
          }
          localMediaRef.current = ms;
          setActiveMediaStream(ms);
          if (videoPreviewRef.current) {
            videoPreviewRef.current.srcObject = ms;
            videoPreviewRef.current.play().catch(() => {});
          }
          refreshDevices();

          // Web Audio mic meter
          try {
            const Ctx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (Ctx && ms.getAudioTracks().length > 0) {
              audioCtx = new Ctx();
              const source = audioCtx.createMediaStreamSource(ms);
              const analyser = audioCtx.createAnalyser();
              analyser.fftSize = 256;
              source.connect(analyser);
              const data = new Uint8Array(analyser.frequencyBinCount);
              analyserTimer = setInterval(() => {
                if (micMutedRef.current) {
                  setMicLevel(0);
                  return;
                }
                analyser.getByteFrequencyData(data);
                let sum = 0;
                for (let i = 0; i < data.length; i += 1) sum += data[i];
                const avg = sum / Math.max(1, data.length);
                setMicLevel(Math.min(100, Math.round((avg / 96) * 100)));
              }, 80);
            }
          } catch {
            // AudioContext optional in headless environments
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCamError(
              'Camera/microphone unavailable or permission denied. You can also broadcast with OBS.'
            );
          }
        });
    } else {
      setCamError('Browser camera access is unavailable.');
    }

    return () => {
      cancelled = true;
      if (analyserTimer) clearInterval(analyserTimer);
      audioCtx?.close().catch(() => {});
      if (localMediaRef.current) {
        localMediaRef.current.getTracks().forEach((t) => t.stop());
        localMediaRef.current = null;
      }
      setActiveMediaStream(null);
    };
  }, [ingestType, selectedCameraId, useLivekitFallbackRoom, refreshDevices]);

  // Sync mute state to local preview tracks
  useEffect(() => {
    const ms = localMediaRef.current;
    if (!ms) return;
    ms.getAudioTracks().forEach((t) => {
      t.enabled = !micMuted;
    });
    ms.getVideoTracks().forEach((t) => {
      t.enabled = !camMuted;
    });
  }, [micMuted, camMuted]);

  // Poll RTMP ingress connection status & host metrics every 5s
  useEffect(() => {
    if (!createdStream?.id) return;
    let active = true;

    const poll = async () => {
      try {
        const dto = await liveApi.getStream(createdStream.id);
        if (!active) return;
        setIngressConnected(Boolean(dto.ingressConnected));
        if (dto.host?.username) setHostUsername(dto.host.username);
        if (isLive) {
          setViewerCount(dto.viewerCount);
          if (dto.recentViewers) setRecentViewers(dto.recentViewers);
          if (dto.summary) setSummaryStats(dto.summary);
          if (dto.status === 'ended' && dto.endReason === 'livekit_closed') {
            setIsLive(false);
            setReconnectOpen(true);
          }
        }
      } catch {
        // Ignore transient polling error
      }
    };

    poll();
    const interval = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [createdStream?.id, isLive]);

  // Subscribe to WS room updates when live
  useEffect(() => {
    if (!isLive || !createdStream?.id) return;
    subscribeLive(createdStream.id);
    return () => unsubscribeLive(createdStream.id);
  }, [isLive, createdStream?.id, subscribeLive, unsubscribeLive]);

  useWsEvent('live.viewer_count', (raw: unknown) => {
    const p = (raw as { payload?: { streamId?: string; count?: number } })?.payload ??
      (raw as { streamId?: string; count?: number });
    if (createdStream?.id && p?.streamId === createdStream.id && typeof p.count === 'number') {
      setViewerCount(p.count);
    }
  });

  useWsEvent('live.ended', (raw: unknown) => {
    const p = (raw as { payload?: { streamId?: string; endReason?: string } })?.payload ??
      (raw as { streamId?: string; endReason?: string });
    if (createdStream?.id && p?.streamId === createdStream.id && p.endReason === 'livekit_closed') {
      setIsLive(false);
      setReconnectOpen(true);
    }
  });

  useEffect(() => {
    if (!isLive || !startedAtMs) return;
    const t = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [isLive, startedAtMs]);

  useEffect(() => {
    return () => {
      whipDisconnectRef.current?.();
      whipDisconnectRef.current = null;
    };
  }, []);

  const handleUploadThumbnail = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 270;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setThumbnailUrl(canvas.toDataURL('image/jpeg', 0.72));
        setCustomThumbSet(true);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const runCountdown = () =>
    new Promise<void>((resolve) => {
      setCountdownSeconds(3);
      setTimeout(() => setCountdownSeconds(2), 900);
      setTimeout(() => setCountdownSeconds(1), 1800);
      setTimeout(() => {
        setCountdownSeconds(null);
        resolve();
      }, 2700);
    });

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || creating) return;

    // For OBS RTMP initial step, generate stream credentials immediately before preflight modal
    if (ingestType === 'rtmp' && !createdStream) {
      setCreating(true);
      try {
        const created = await liveApi.createStream({
          title: title.trim(),
          category,
          ingestType,
          audience,
          thumbnailUrl,
        });
        setCreatedStream(created);
        toast({
          title: 'OBS credentials ready',
          description: 'Paste Server URL & Stream Key in OBS, then review & go live.',
        });
      } catch (err) {
        setGoLiveError(err instanceof Error ? err.message : 'Unable to generate OBS stream key.');
      } finally {
        setCreating(false);
      }
      return;
    }

    setPreflightOpen(true);
  };

  const executeGoLive = async () => {
    if (!title.trim() || creating) return;
    setPreflightOpen(false);
    setGoLiveError(null);
    setCreating(true);

    try {
      // Allow Radix Dialog close animation to finish before displaying countdown over camera preview
      await new Promise((r) => setTimeout(r, 220));
      await runCountdown();

      let streamInfo = createdStream;
      if (!streamInfo) {
        streamInfo = await liveApi.createStream({
          title: title.trim(),
          category,
          ingestType,
          audience,
          thumbnailUrl,
        });
        setCreatedStream(streamInfo);
      }

      if (streamInfo.ingestType === 'whip' && localMediaRef.current && streamInfo.whipUrl) {
        try {
          const disconnect = await connectWhipBroadcast(
            streamInfo.whipUrl,
            localMediaRef.current,
            streamInfo.token
          );
          whipDisconnectRef.current = disconnect;
        } catch {
          localMediaRef.current.getTracks().forEach((t) => t.stop());
          localMediaRef.current = null;
          if (videoPreviewRef.current) {
            videoPreviewRef.current.srcObject = null;
          }
          setUseLivekitFallbackRoom(true);
        }
      } else if (streamInfo.ingestType === 'whip' && streamInfo.token) {
        if (localMediaRef.current) {
          localMediaRef.current.getTracks().forEach((t) => t.stop());
          localMediaRef.current = null;
        }
        setUseLivekitFallbackRoom(true);
      }

      await liveApi.goLive(streamInfo.id, {
        notifyFollowers: true,
        testNotification,
      });
      setIsLive(true);
      setStartedAtMs(Date.now());
      triggerHaptic('medium');
      toast({ title: "You're live!", description: 'Your broadcast is now visible to viewers.' });
    } catch (err) {
      setCountdownSeconds(null);
      setGoLiveError(err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleEndStream = async () => {
    if (!createdStream?.id || ending) return;
    setEnding(true);
    try {
      try {
        whipDisconnectRef.current?.();
      } catch {
        // Ensure WHIP teardown never blocks ending the stream on the backend
      }
      whipDisconnectRef.current = null;
      await liveApi.endStream(createdStream.id, 'host_ended');
      setUseLivekitFallbackRoom(false);
      if (localMediaRef.current) {
        localMediaRef.current.getTracks().forEach((t) => t.stop());
        localMediaRef.current = null;
      }
      setActiveMediaStream(null);
      useLiveStore.getState().onLiveEnded(createdStream.id);
      queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      const finalStream = await liveApi.getStream(createdStream.id).catch(() => null);
      setSummaryStats(
        finalStream?.summary ?? {
          durationSeconds: elapsedSeconds,
          peakViewerCount: viewerCount,
          chatMessagesCount: 0,
          newFollowersCount: 0,
          heartsCount: 0,
          topSupporter: null,
        }
      );
      setIsLive(false);
      triggerHaptic('light');
      setSummaryModalOpen(true);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to end stream',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    } finally {
      setEnding(false);
    }
  };

  const handleReplaceWhipVideoTrack = useCallback((track: MediaStreamTrack | null) => {
    whipDisconnectRef.current?.replaceVideoTrack?.(track).catch(() => {});
  }, []);

  const handleFlipCamera = () => {
    if (cameras.length < 2) return;
    const idx = cameras.findIndex((c) => c.deviceId === selectedCameraId);
    const nextCam = cameras[(idx + 1) % cameras.length];
    if (nextCam) {
      setSelectedCameraId(nextCam.deviceId);
    }
  };

  const handleRestartAfterDisconnect = async () => {
    setRestarting(true);
    setCreatedStream(null);
    setReconnectOpen(false);
    setUseLivekitFallbackRoom(false);
    try {
      const recreated = await liveApi.createStream({
        title: title.trim() || 'Live Stream',
        category,
        ingestType,
        audience,
        thumbnailUrl,
      });
      setCreatedStream(recreated);
      if (recreated.ingestType === 'whip' && recreated.token) {
        setUseLivekitFallbackRoom(true);
      }
      await liveApi.goLive(recreated.id, { notifyFollowers: true });
      setIsLive(true);
      setStartedAtMs(Date.now());
      setElapsedSeconds(0);
      toast({ title: "You're live again!" });
    } catch (err) {
      setGoLiveError(err instanceof Error ? err.message : 'Could not restart broadcast.');
    } finally {
      setRestarting(false);
    }
  };

  return (
    <div>
      <AppHeader title="Go Live" />

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {!isLive ? (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Left column: Broadcast Source + Preview + Audio/Camera controls */}
            <div className="lg:col-span-3 space-y-4">
              {!createdStream && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIngestType('whip')}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl border p-3.5 text-left transition-colors',
                      ingestType === 'whip'
                        ? 'border-primary bg-primary/10'
                        : 'hover:bg-muted'
                    )}
                    data-testid="ingest-mode-whip"
                  >
                    <Video className="w-5 h-5 text-primary shrink-0" />
                    <div>
                      <p className="text-sm font-semibold">Browser Camera</p>
                      <p className="text-xs text-muted-foreground">Instant WebRTC / WHIP</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIngestType('rtmp')}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl border p-3.5 text-left transition-colors',
                      ingestType === 'rtmp'
                        ? 'border-primary bg-primary/10'
                        : 'hover:bg-muted'
                    )}
                    data-testid="ingest-mode-rtmp"
                  >
                    <Server className="w-5 h-5 text-primary shrink-0" />
                    <div>
                      <p className="text-sm font-semibold">Use OBS (RTMP)</p>
                      <p className="text-xs text-muted-foreground">OBS / StreamYard</p>
                    </div>
                  </button>
                </div>
              )}

              {ingestType === 'whip' ? (
                <Card>
                  <CardContent className="p-3.5 space-y-3">
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-zinc-950 border flex items-center justify-center">
                      <video
                        ref={videoPreviewRef}
                        autoPlay
                        muted
                        playsInline
                        onLoadedData={() => capturePreviewThumbnail()}
                        className={cn(
                          'w-full h-full object-cover',
                          mirrored && '-scale-x-100'
                        )}
                        data-testid="live-create-camera-preview"
                      />
                      <GoLiveCountdownOverlay secondsLeft={countdownSeconds} />
                      {camError && (
                        <div className="absolute inset-0 flex items-center justify-center p-6 text-center bg-black/75 text-xs text-amber-300">
                          {camError}
                        </div>
                      )}
                    </div>

                    {/* Mic meter + camera selector + mirror toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2.5" data-testid="live-mic-meter">
                        <Button
                          type="button"
                          size="icon"
                          variant={micMuted ? 'destructive' : 'outline'}
                          className="h-8 w-8"
                          onClick={() => setMicMuted((v) => !v)}
                          aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                        >
                          {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </Button>
                        <div className="flex items-end gap-0.5 h-5">
                          {METER_THRESHOLDS.map((t, idx) => (
                            <span
                              key={t}
                              className={cn(
                                'w-1.5 rounded-full transition-all duration-75',
                                idx < 4 ? 'h-2.5' : idx < 8 ? 'h-3.5' : 'h-4.5',
                                !micMuted && micLevel >= t
                                  ? idx >= 9
                                    ? 'bg-red-500'
                                    : 'bg-emerald-500'
                                  : 'bg-muted'
                              )}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {cameras.length > 0 && (
                          <Select value={selectedCameraId} onValueChange={setSelectedCameraId}>
                            <SelectTrigger
                              className="h-8 text-xs w-44"
                              data-testid="live-camera-select"
                            >
                              <Camera className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                              <SelectValue placeholder="Default Camera" />
                            </SelectTrigger>
                            <SelectContent>
                              {cameras.map((cam, i) => (
                                <SelectItem key={cam.deviceId || i} value={cam.deviceId || `cam-${i}`}>
                                  {cam.label || `Camera ${i + 1}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}

                        <Button
                          type="button"
                          size="sm"
                          variant={mirrored ? 'secondary' : 'outline'}
                          className="h-8 text-xs gap-1.5"
                          onClick={() => setMirrored((v) => !v)}
                          data-testid="live-mirror-toggle"
                        >
                          <FlipHorizontal2 className="w-3.5 h-3.5" />
                          Mirror
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-4">
                  <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-zinc-950 border flex flex-col items-center justify-center p-6 text-center text-white/85 space-y-2.5">
                    <GoLiveCountdownOverlay secondsLeft={countdownSeconds} />
                    {ingressConnected ? (
                      <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                    ) : (
                      <Server className="w-10 h-10 text-amber-400 animate-pulse" />
                    )}
                    <p className="text-sm font-semibold">
                      {ingressConnected ? 'OBS connected' : 'Waiting for OBS connection'}
                    </p>
                    <p className="text-xs text-white/60 max-w-sm">
                      {createdStream
                        ? 'Copy the Server URL and Stream Key below into OBS Studio -> Settings -> Stream, then start streaming.'
                        : 'Fill in your stream title on the right and click Generate OBS Key.'}
                    </p>
                  </div>

                  {createdStream?.rtmpUrl && createdStream.streamKey && (
                    <RtmpCredentialsPanel
                      rtmpUrl={createdStream.rtmpUrl}
                      streamKey={createdStream.streamKey}
                      ingressConnected={ingressConnected}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Right column: Settings Panel */}
            <Card className="lg:col-span-2 h-fit">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Radio className="w-5 h-5 text-red-500" />
                  Stream Settings
                </CardTitle>
                <CardDescription>
                  Max duration 8 hours. Set title, category, and who can watch.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSetupSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="live-title">Stream Title</Label>
                      <span
                        className="text-[11px] tabular-nums text-muted-foreground"
                        data-testid="live-title-counter"
                      >
                        {title.length}/100
                      </span>
                    </div>
                    <Input
                      id="live-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={100}
                      required
                      disabled={Boolean(createdStream)}
                      placeholder="What are you streaming today?"
                      data-testid="live-create-title"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Category</Label>
                    <Select
                      value={category}
                      onValueChange={(v) => setCategory(v as LiveStreamCategory)}
                      disabled={Boolean(createdStream)}
                    >
                      <SelectTrigger data-testid="live-create-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORY_OPTIONS.map(({ value, label, Icon }) => (
                          <SelectItem key={value} value={value}>
                            <span className="inline-flex items-center gap-2">
                              <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                              {label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Audience</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={Boolean(createdStream)}
                        onClick={() => setAudience('everyone')}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-lg border py-2 px-3 text-xs font-medium transition-colors',
                          audience === 'everyone'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'hover:bg-muted'
                        )}
                        data-testid="audience-everyone-btn"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        Everyone
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(createdStream)}
                        onClick={() => setAudience('followers')}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-lg border py-2 px-3 text-xs font-medium transition-colors',
                          audience === 'followers'
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'hover:bg-muted'
                        )}
                        data-testid="audience-followers-btn"
                      >
                        <Users className="w-3.5 h-3.5" />
                        Followers only
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label>Thumbnail</Label>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-[11px] gap-1"
                          disabled={Boolean(createdStream)}
                          onClick={() => {
                            setCustomThumbSet(false);
                            capturePreviewThumbnail();
                          }}
                        >
                          <RefreshCw className="w-3 h-3" />
                          Auto
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-[11px] gap-1"
                          disabled={Boolean(createdStream)}
                          onClick={() => thumbInputRef.current?.click()}
                          data-testid="live-upload-thumb-btn"
                        >
                          <ImagePlus className="w-3 h-3" />
                          Upload
                        </Button>
                      </div>
                    </div>
                    <input
                      ref={thumbInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleUploadThumbnail}
                      className="hidden"
                      data-testid="live-thumb-file-input"
                    />
                    <div className="aspect-video w-full rounded-lg border bg-muted overflow-hidden flex items-center justify-center">
                      {thumbnailUrl ? (
                        <img
                          src={thumbnailUrl}
                          alt="Stream thumbnail preview"
                          className="w-full h-full object-cover"
                          data-testid="live-thumb-preview"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Auto thumbnail ready</span>
                      )}
                    </div>
                  </div>

                  {/* Advanced: Save VOD (disabled v7 preview) */}
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div
                          className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground cursor-not-allowed opacity-75"
                          data-testid="live-save-vod-disabled"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" />
                            Save VOD after stream
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                            Coming soon
                          </span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Coming soon in v7</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>

                  <div className="flex items-center justify-between pt-2 gap-2">
                    <Button asChild variant="outline">
                      <Link href="/live">Cancel</Link>
                    </Button>
                    <Button
                      type="submit"
                      disabled={creating || !title.trim()}
                      className="bg-red-600 hover:bg-red-700 text-white gap-2"
                      data-testid="go-live-submit-btn"
                    >
                      {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                      <Radio className="w-4 h-4" />
                      {ingestType === 'rtmp' && !createdStream ? 'Generate OBS Key' : 'Go Live'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        ) : (
          createdStream && (
            <LiveHostDashboard
              stream={createdStream}
              title={title}
              ingestType={ingestType}
              userId={userId}
              useLivekitFallbackRoom={useLivekitFallbackRoom}
              mirrored={mirrored}
              selectedCameraId={selectedCameraId}
              micMuted={micMuted}
              camMuted={camMuted}
              canFlipCamera={cameras.length > 1}
              onToggleMic={() => setMicMuted((v) => !v)}
              onToggleCam={() => setCamMuted((v) => !v)}
              onFlipCamera={handleFlipCamera}
              viewerCount={viewerCount}
              elapsedSeconds={elapsedSeconds}
              ingressConnected={ingressConnected}
              recentViewers={recentViewers}
              initialHeartsCount={summaryStats?.heartsCount ?? 0}
              initialTopSupporter={summaryStats?.topSupporter ?? null}
              videoPreviewRef={videoPreviewRef}
              activeMediaStream={activeMediaStream}
              onReplaceWhipVideoTrack={handleReplaceWhipVideoTrack}
              onRequestEnd={handleEndStream}
              ending={ending}
            />
          )
        )}
      </div>

      <PreflightConfirmModal
        open={preflightOpen}
        onOpenChange={setPreflightOpen}
        title={title}
        category={category}
        audience={audience}
        ingestType={ingestType}
        testNotification={testNotification}
        onTestNotificationChange={setTestNotification}
        onConfirm={executeGoLive}
        submitting={creating}
      />

      <GoLiveErrorModal
        errorMessage={goLiveError}
        onDismiss={() => setGoLiveError(null)}
        onRetry={executeGoLive}
        retrying={creating}
      />

      <PostStreamSummaryModal
        open={summaryModalOpen}
        title={title}
        username={hostUsername}
        summary={summaryStats}
        onDone={() => {
          setSummaryModalOpen(false);
          router.push('/live');
        }}
      />

      <StreamReconnectModal
        open={reconnectOpen}
        onRestart={handleRestartAfterDisconnect}
        onClose={() => {
          setReconnectOpen(false);
          router.push('/live');
        }}
        restarting={restarting}
      />
    </div>
  );
}
