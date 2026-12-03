'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import '@livekit/components-styles';
import { LiveKitRoom, useLocalParticipant, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import {
  Camera,
  CameraOff,
  Loader2,
  Mic,
  MicOff,
  Radio,
  Server,
  Square,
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
import { RtmpCredentialsPanel } from '@/components/live/rtmp-credentials-panel';
import { ViewerCountBadge } from '@/components/live/viewer-count-badge';
import { LiveChat } from '@/components/live/live-chat';
import {
  connectWhipBroadcast,
  liveApi,
  resolveLivekitPublicUrl,
  type CreateLiveStreamResponse,
  type LiveStreamCategory,
  type LiveStreamIngestType,
} from '@/lib/live-api';
import { useAuthStore } from '@/lib/auth-store';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

function HostMediaControls({
  micMuted,
  camMuted,
  onToggleMic,
  onToggleCam,
  videoPreviewRef,
}: {
  micMuted: boolean;
  camMuted: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  videoPreviewRef: React.RefObject<HTMLVideoElement | null>;
}) {
  const { localParticipant } = useLocalParticipant();
  const localTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }]);

  useEffect(() => {
    localParticipant?.setMicrophoneEnabled(!micMuted).catch(() => {});
  }, [localParticipant, micMuted]);

  useEffect(() => {
    localParticipant?.setCameraEnabled(!camMuted).catch(() => {});
  }, [localParticipant, camMuted]);

  useEffect(() => {
    const videoEl = videoPreviewRef.current;
    const pub = localTracks.find((t) => t.participant.isLocal)?.publication;
    const track = pub?.track;
    if (!videoEl || !track) return;
    track.attach(videoEl);
    return () => {
      track.detach(videoEl);
    };
  }, [localTracks, videoPreviewRef]);

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant={micMuted ? 'destructive' : 'secondary'}
        size="sm"
        onClick={onToggleMic}
        className="gap-1.5"
        data-testid="host-toggle-mic-btn"
      >
        {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        {micMuted ? 'Unmute Mic' : 'Mute Mic'}
      </Button>
      <Button
        type="button"
        variant={camMuted ? 'destructive' : 'secondary'}
        size="sm"
        onClick={onToggleCam}
        className="gap-1.5"
        data-testid="host-toggle-cam-btn"
      >
        {camMuted ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
        {camMuted ? 'Camera Off' : 'Mute Camera'}
      </Button>
    </div>
  );
}

export default function CreateLiveStreamPage() {
  const router = useRouter();
  const userId = useAuthStore((s) => s.user?.userId || '');
  const { subscribeLive, unsubscribeLive } = useWsClient();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<LiveStreamCategory>('talk');
  const [ingestType, setIngestType] = useState<LiveStreamIngestType>('whip');

  const [createdStream, setCreatedStream] = useState<CreateLiveStreamResponse | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [viewerCount, setViewerCount] = useState(0);

  const [micMuted, setMicMuted] = useState(false);
  const [camMuted, setCamMuted] = useState(false);
  const [creating, setCreating] = useState(false);
  const [ending, setEnding] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [useLivekitFallbackRoom, setUseLivekitFallbackRoom] = useState(false);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const localMediaRef = useRef<MediaStream | null>(null);
  const whipDisconnectRef = useRef<(() => void) | null>(null);

  // Camera preview for Browser mode before/during stream
  useEffect(() => {
    if (ingestType !== 'whip') {
      if (localMediaRef.current) {
        localMediaRef.current.getTracks().forEach((t) => t.stop());
        localMediaRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setCamError(null);
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: true })
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localMediaRef.current = stream;
          if (videoPreviewRef.current) {
            videoPreviewRef.current.srcObject = stream;
          }
        })
        .catch(() => {
          if (!cancelled) {
            setCamError('Camera/microphone unavailable or permission denied. You can also broadcast with OBS.');
          }
        });
    } else {
      setCamError('Browser camera access is unavailable.');
    }

    return () => {
      cancelled = true;
      if (localMediaRef.current) {
        localMediaRef.current.getTracks().forEach((t) => t.stop());
        localMediaRef.current = null;
      }
    };
  }, [ingestType]);

  // Toggle local preview tracks for WHIP mode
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

  // Subscribe to WS updates when live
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

  const handleGoLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || creating) return;

    setCreating(true);
    try {
      let streamInfo = createdStream;
      if (!streamInfo) {
        streamInfo = await liveApi.createStream({
          title: title.trim(),
          category,
          ingestType,
        });
        setCreatedStream(streamInfo);
      }

      if (streamInfo.ingestType === 'rtmp' && !isLive) {
        // For OBS mode, first step shows credentials; user clicks Go Live once OBS is streaming (or clicks Go Live immediately)
        if (!createdStream) {
          toast({
            title: 'Stream created',
            description: 'Copy the RTMP URL & Stream Key into OBS, then click Go Live.',
          });
          setCreating(false);
          return;
        }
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
          // Release preview getUserMedia handles before LiveKitRoom opens the camera
          localMediaRef.current.getTracks().forEach((t) => t.stop());
          localMediaRef.current = null;
          if (videoPreviewRef.current) {
            videoPreviewRef.current.srcObject = null;
          }
          // Fallback to LiveKit WebRTC room publishing so browser broadcast still streams cleanly
          setUseLivekitFallbackRoom(true);
        }
      } else if (streamInfo.ingestType === 'whip' && streamInfo.token) {
        if (localMediaRef.current) {
          localMediaRef.current.getTracks().forEach((t) => t.stop());
          localMediaRef.current = null;
        }
        setUseLivekitFallbackRoom(true);
      }

      await liveApi.goLive(streamInfo.id);
      setIsLive(true);
      setStartedAtMs(Date.now());
      toast({ title: 'Stream started' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Could not start stream',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleEndStream = async () => {
    if (!createdStream?.id || ending) return;
    setEnding(true);
    try {
      whipDisconnectRef.current?.();
      whipDisconnectRef.current = null;
      await liveApi.endStream(createdStream.id, 'host_ended');
      toast({ title: 'Live stream ended' });
      router.push('/live');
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

  const formatTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  return (
    <div>
      <AppHeader title="Go Live" />

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {!isLive ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Radio className="w-5 h-5 text-red-500" />
                Create Live Broadcast
              </CardTitle>
              <CardDescription>
                Choose browser camera mode (WHIP/WebRTC) or OBS Studio RTMP ingest. Max duration: 8 hours.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleGoLive} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="live-title">Stream Title</Label>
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
                        <SelectItem value="talk">Talk</SelectItem>
                        <SelectItem value="gaming">Gaming</SelectItem>
                        <SelectItem value="music">Music</SelectItem>
                        <SelectItem value="education">Education</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {!createdStream && (
                  <div className="space-y-2">
                    <Label>Broadcast Source</Label>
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
                          <p className="text-xs text-muted-foreground">OBS / StreamYard URL + Key</p>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {ingestType === 'whip' && (
                  <div className="space-y-2">
                    <div className="relative aspect-video max-h-[340px] w-full rounded-xl overflow-hidden bg-zinc-950 border flex items-center justify-center">
                      <video
                        ref={videoPreviewRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      {camError && (
                        <div className="absolute inset-0 flex items-center justify-center p-6 text-center bg-black/75 text-xs text-amber-300">
                          {camError}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {createdStream?.ingestType === 'rtmp' && createdStream.rtmpUrl && createdStream.streamKey && (
                  <RtmpCredentialsPanel
                    rtmpUrl={createdStream.rtmpUrl}
                    streamKey={createdStream.streamKey}
                  />
                )}

                <div className="flex items-center justify-between pt-2">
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
                    {createdStream
                      ? 'Go Live Now'
                      : ingestType === 'rtmp'
                      ? 'Generate OBS Key'
                      : 'Go Live'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : (
          createdStream && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" data-testid="host-live-dashboard">
              <div className="lg:col-span-2 space-y-4">
                <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-950 border">
                  {ingestType === 'whip' ? (
                    <video
                      ref={videoPreviewRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-white/80 space-y-2 p-6 text-center">
                      <Server className="w-10 h-10 text-emerald-400" />
                      <p className="text-sm font-semibold">OBS RTMP Broadcast Active</p>
                      <p className="text-xs text-white/60">
                        Stream ID: {createdStream.id} • Title: {title}
                      </p>
                    </div>
                  )}

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-xs font-bold uppercase text-white">
                        <Radio className="w-3.5 h-3.5 animate-pulse" />
                        LIVE
                      </span>
                      <span className="rounded-full bg-black/75 text-white px-2.5 py-1 text-xs font-mono">
                        {formatTimer(elapsedSeconds)}
                      </span>
                    </div>
                    <ViewerCountBadge count={viewerCount} />
                  </div>
                </div>

                {useLivekitFallbackRoom && createdStream.token && (
                  <LiveKitRoom
                    serverUrl={resolveLivekitPublicUrl(createdStream.livekitUrl)}
                    token={createdStream.token}
                    connect={true}
                    audio={!micMuted}
                    video={!camMuted}
                  >
                    <HostMediaControls
                      micMuted={micMuted}
                      camMuted={camMuted}
                      onToggleMic={() => setMicMuted((v) => !v)}
                      onToggleCam={() => setCamMuted((v) => !v)}
                      videoPreviewRef={videoPreviewRef}
                    />
                  </LiveKitRoom>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3.5">
                  {!useLivekitFallbackRoom && ingestType === 'whip' ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant={micMuted ? 'destructive' : 'secondary'}
                        size="sm"
                        onClick={() => setMicMuted((v) => !v)}
                        className="gap-1.5"
                      >
                        {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        {micMuted ? 'Unmute Mic' : 'Mute Mic'}
                      </Button>
                      <Button
                        type="button"
                        variant={camMuted ? 'destructive' : 'secondary'}
                        size="sm"
                        onClick={() => setCamMuted((v) => !v)}
                        className="gap-1.5"
                      >
                        {camMuted ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                        {camMuted ? 'Camera Off' : 'Mute Camera'}
                      </Button>
                    </div>
                  ) : (
                    <div className="text-xs text-muted-foreground">
                      Share watch link:{' '}
                      <Link href={`/live/${createdStream.id}`} className="text-primary underline">
                        /live/{createdStream.id}
                      </Link>
                    </div>
                  )}

                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleEndStream}
                    disabled={ending}
                    className="gap-1.5"
                    data-testid="end-stream-btn"
                  >
                    {ending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    )}
                    End Stream
                  </Button>
                </div>

                {createdStream.ingestType === 'rtmp' && createdStream.rtmpUrl && createdStream.streamKey && (
                  <RtmpCredentialsPanel
                    rtmpUrl={createdStream.rtmpUrl}
                    streamKey={createdStream.streamKey}
                  />
                )}
              </div>

              <div className="h-[460px] lg:h-[520px]">
                <LiveChat streamId={createdStream.id} hostId={userId} />
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
