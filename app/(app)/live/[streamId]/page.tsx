'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronUp,
  Flag,
  Heart,
  Loader2,
  MessageSquare,
  PanelRightClose,
  RefreshCw,
  Share2,
  ShieldAlert,
  Square,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LiveHeader } from '@/components/live/live-header';
import { LivePlayer } from '@/components/live/live-player';
import { LiveChat } from '@/components/live/live-chat';
import { HeartAnimation, type HeartAnimationHandle } from '@/components/live/heart-animation';
import { EndStreamConfirmModal } from '@/components/live/live-host-modals';
import { ReportDialog } from '@/components/reports/ReportDialog';
import { ShareDialog } from '@/components/social/ShareDialog';
import {
  liveApi,
  StreamEndedError,
  StreamFullError,
  type LiveStreamDTO,
} from '@/lib/live-api';
import { useAuthStore } from '@/lib/auth-store';
import { useLiveStore } from '@/lib/live-store';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { toast } from '@/components/ui/use-toast';

export default function LiveWatchPage() {
  const params = useParams<{ streamId: string }>();
  const streamId = params?.streamId || '';
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const { subscribeLive, unsubscribeLive } = useWsClient();

  const [stream, setStream] = useState<LiveStreamDTO | null>(null);
  const [viewerCount, setViewerCount] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [streamEnded, setStreamEnded] = useState(false);
  const [streamFull, setStreamFull] = useState(false);
  const [bannedFromStream, setBannedFromStream] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const [chatOpen, setChatOpen] = useState(true);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [endingStream, setEndingStream] = useState(false);
  const [mutedAudio, setMutedAudio] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(true);

  const isHostViewer = Boolean(stream && currentUserId && stream.hostId === currentUserId);

  const heartRef = useRef<HeartAnimationHandle>(null);
  const hideOverlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetOverlayTimer = useCallback(() => {
    setOverlayVisible(true);
    if (hideOverlayTimerRef.current) clearTimeout(hideOverlayTimerRef.current);
    hideOverlayTimerRef.current = setTimeout(() => {
      setOverlayVisible(false);
    }, 3200);
  }, []);

  useEffect(() => {
    resetOverlayTimer();
    return () => {
      if (hideOverlayTimerRef.current) clearTimeout(hideOverlayTimerRef.current);
    };
  }, [resetOverlayTimer]);

  // Load stream metadata + watch token; auto-retry after 5s on transient failure
  useEffect(() => {
    if (!streamId) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    setLoading(true);
    setErrorMsg(null);
    setStreamFull(false);

    (async () => {
      try {
        const meta = await liveApi.getStream(streamId);
        if (cancelled) return;
        setStream(meta);
        setViewerCount(meta.viewerCount);
        useLiveStore.getState().markLiveWatched(meta.hostId);

        if (meta.status === 'ended') {
          setStreamEnded(true);
          return;
        }

        const watch = await liveApi.getWatchToken(streamId);
        if (cancelled) return;
        setToken(watch.token);
        setLivekitUrl(watch.livekitUrl);
        setViewerCount(watch.viewerCount);
        setStreamEnded(false);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof StreamFullError) {
          setStreamFull(true);
        } else if (err instanceof StreamEndedError) {
          setStreamEnded(true);
        } else {
          const msg = err instanceof Error ? err.message : 'Connection failed';
          setErrorMsg(msg);
          if (!/forbidden|private|followers|not found/i.test(msg)) {
            retryTimer = setTimeout(() => {
              if (!cancelled) setRetryCount((c) => c + 1);
            }, 5000);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [streamId, retryCount]);

  // 5s metadata/viewer count poll fallback while live
  useEffect(() => {
    if (!streamId || streamEnded || streamFull || errorMsg || bannedFromStream) return;
    const id = setInterval(async () => {
      try {
        const updated = await liveApi.getStream(streamId);
        setViewerCount(updated.viewerCount);
        if (updated.status === 'ended') {
          setStreamEnded(true);
          setStream(updated);
        }
      } catch {
        // Ignore transient poll hiccup
      }
    }, 5000);
    return () => clearInterval(id);
  }, [streamId, streamEnded, streamFull, errorMsg, bannedFromStream]);

  useEffect(() => {
    if (!streamId || streamEnded || streamFull || errorMsg || bannedFromStream) return;
    subscribeLive(streamId);
    return () => unsubscribeLive(streamId);
  }, [streamId, streamEnded, streamFull, errorMsg, bannedFromStream, subscribeLive, unsubscribeLive]);

  useWsEvent('live.viewer_count', (raw: unknown) => {
    const p = (raw as { payload?: { streamId?: string; count?: number } })?.payload ??
      (raw as { streamId?: string; count?: number });
    if (p?.streamId === streamId && typeof p.count === 'number') {
      setViewerCount(p.count);
    }
  });

  useWsEvent('live.ended', (raw: unknown) => {
    const p = (raw as { payload?: { streamId?: string } })?.payload ?? (raw as { streamId?: string });
    if (p?.streamId === streamId) {
      setStreamEnded(true);
      setStream((prev) => (prev ? { ...prev, status: 'ended' } : prev));
    }
  });

  const handleCopyLink = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Stream link copied' });
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShare = () => {
    setShareOpen(true);
  };

  const handleHostEndStream = async () => {
    if (!streamId || endingStream) return;
    setEndingStream(true);
    try {
      await liveApi.endStream(streamId, 'host_ended');
      setStreamEnded(true);
      setStream((prev) => (prev ? { ...prev, status: 'ended', viewerCount: 0 } : prev));
      setEndConfirmOpen(false);
      useLiveStore.getState().onLiveEnded(streamId);
      queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      toast({ title: 'Stream ended', description: 'Your live broadcast has been stopped.' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to end stream',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setEndingStream(false);
    }
  };

  if (loading) {
    return (
      <div
        data-testid="live-watch-loading"
        className="relative flex flex-col items-center justify-center min-h-[70vh] gap-3 text-sm text-muted-foreground p-6 text-center"
      >
        {stream?.thumbnailUrl && (
          <img
            src={stream.thumbnailUrl}
            alt="Loading stream thumbnail"
            className="w-64 aspect-video rounded-xl object-cover border opacity-75 shadow"
          />
        )}
        <div className="flex items-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-red-500" />
          <span>Connecting to stream...</span>
        </div>
      </div>
    );
  }

  if (bannedFromStream) {
    return (
      <div
        data-testid="live-stream-banned"
        className="max-w-lg mx-auto my-16 rounded-xl border p-10 text-center space-y-3 bg-card"
      >
        <ShieldAlert className="w-10 h-10 text-destructive mx-auto" />
        <h2 className="text-xl font-bold">You were removed from this stream</h2>
        <p className="text-sm text-muted-foreground">
          The host restricted your access to this live broadcast.
        </p>
        <Button asChild size="sm" variant="secondary">
          <Link href="/live">Back to Live</Link>
        </Button>
      </div>
    );
  }

  if (streamFull) {
    return (
      <div
        data-testid="live-stream-full"
        className="max-w-lg mx-auto my-16 rounded-xl border p-10 text-center space-y-3 bg-card"
      >
        <Users className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-xl font-bold">Stream full</h2>
        <p className="text-sm text-muted-foreground">
          This broadcast has reached maximum concurrent viewer capacity.
        </p>
        <Button asChild size="sm" variant="secondary">
          <Link href="/live">Browse other streams</Link>
        </Button>
      </div>
    );
  }

  if (errorMsg || !stream) {
    return (
      <div
        data-testid="live-watch-error"
        className="max-w-lg mx-auto my-16 rounded-xl border p-10 text-center space-y-4 bg-card"
      >
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold">Connection failed</h2>
          <p className="text-sm text-muted-foreground">
            {errorMsg || 'Unable to connect to this live stream.'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => setRetryCount((c) => c + 1)}
            className="gap-1.5"
            data-testid="live-watch-retry-btn"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/live">Back to live</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 h-[100dvh] bg-black pb-[env(safe-area-inset-bottom)] lg:static lg:h-auto lg:pb-0 lg:z-auto lg:bg-transparent flex flex-col max-w-[1440px] w-full mx-auto lg:px-6 lg:py-4 lg:gap-3"
      data-testid="live-watch-shell"
    >
      {/* Desktop Top Header */}
      <div className="hidden lg:block shrink-0">
        <LiveHeader
          stream={stream}
          viewerCount={viewerCount}
          isHost={isHostViewer}
          onEndStream={() => setEndConfirmOpen(true)}
          endingStream={endingStream}
          onShare={handleShare}
          onCopyLink={handleCopyLink}
          onReport={stream.hostId ? () => setReportOpen(true) : undefined}
        />
      </div>

      {/* Mobile Floating Overlay Header (auto-fades on tap unless host/ended) */}
      <div
        className={
          overlayVisible || isHostViewer || streamEnded
            ? 'lg:hidden absolute top-0 inset-x-0 z-30 transition-opacity duration-200 opacity-100'
            : 'lg:hidden absolute top-0 inset-x-0 z-30 transition-opacity duration-200 opacity-0 pointer-events-none'
        }
      >
        <LiveHeader
          stream={stream}
          viewerCount={viewerCount}
          overlayMode
          isHost={isHostViewer}
          onEndStream={() => setEndConfirmOpen(true)}
          endingStream={endingStream}
          onShare={handleShare}
          onCopyLink={handleCopyLink}
          onReport={stream.hostId ? () => setReportOpen(true) : undefined}
        />
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:items-start lg:gap-4 relative">
        <div className="flex-1 min-h-0 min-w-0 flex flex-col lg:gap-3 relative">
          <div className="flex-1 min-h-0 lg:flex-initial lg:aspect-video lg:max-h-[calc(100vh-12.5rem)] w-full relative">
            <LivePlayer
              token={token}
              livekitUrl={livekitUrl}
              streamEnded={streamEnded}
              hostId={stream.hostId}
              hostUsername={stream.host?.username}
              hostName={stream.host?.name}
              hostAvatarUrl={stream.host?.avatarUrl}
              isFollowingHost={stream.isFollowingHost}
              thumbnailUrl={stream.thumbnailUrl}
              mutedAudio={mutedAudio}
              onToggleMuteAudio={() => setMutedAudio((v) => !v)}
              onDoubleTapHeart={() => heartRef.current?.triggerBurst(1)}
              onTapStage={resetOverlayTimer}
              showControls={overlayVisible || streamEnded}
            />
          </div>

          {/* Desktop Action Bar */}
          <div className="hidden lg:flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-card/95 backdrop-blur px-4 py-2.5 shadow-sm">
            <div className="flex items-center gap-2">
              <HeartAnimation ref={heartRef} streamId={streamId} disabled={streamEnded} />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMutedAudio((v) => !v)}
                className="gap-1.5 rounded-full"
                data-testid="live-desktop-mute-btn"
              >
                {mutedAudio ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {mutedAudio ? 'Unmute' : 'Audio'}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="gap-1.5 rounded-full"
                data-testid="live-share-btn"
              >
                <Share2 className="w-4 h-4" />
                Share
              </Button>

              {stream.hostId && !isHostViewer && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setReportOpen(true)}
                  className="gap-1.5 rounded-full text-muted-foreground hover:text-destructive"
                  data-testid="live-report-btn"
                >
                  <Flag className="w-4 h-4" />
                  Report
                </Button>
              )}

              {isHostViewer && !streamEnded && (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setEndConfirmOpen(true)}
                  disabled={endingStream}
                  className="gap-1.5 rounded-full font-semibold"
                  data-testid="watch-end-stream-btn"
                >
                  {endingStream ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  )}
                  End Stream
                </Button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setChatOpen((v) => !v)}
              className="gap-1.5 rounded-full"
              data-testid="live-toggle-chat-btn"
            >
              {chatOpen ? (
                <>
                  <PanelRightClose className="w-4 h-4" />
                  Hide Chat
                </>
              ) : (
                <>
                  <MessageSquare className="w-4 h-4" />
                  Show Chat
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Responsive Live Chat Panel (sidebar on desktop, bottom sheet on mobile) */}
        {(chatOpen || mobileChatOpen) && (
          <div
            data-testid={mobileChatOpen ? 'mobile-viewer-chat-sheet' : 'desktop-viewer-chat-sidebar'}
            className={
              mobileChatOpen
                ? 'fixed inset-x-0 bottom-16 z-30 h-[50vh] px-2 pb-2 lg:static lg:inset-auto lg:bottom-auto lg:z-auto lg:w-[360px] lg:h-[min(calc(100vh-8rem),46rem)] lg:p-0 shrink-0'
                : 'hidden lg:block w-[360px] h-[min(calc(100vh-8rem),46rem)] shrink-0'
            }
          >
            <LiveChat
              streamId={streamId}
              hostId={stream.hostId}
              disabled={streamEnded}
              isMuted={Boolean(stream.isMutedInChat)}
              onQuickHeart={() => heartRef.current?.triggerBurst(1)}
              onBanned={() => setBannedFromStream(true)}
              className="shadow-2xl lg:shadow-none"
            />
          </div>
        )}
      </div>

      {/* Mobile Floating Bottom Controls Bar */}
      <div className="lg:hidden bg-black/85 border-t border-white/10 px-3 py-2.5 pb-4 flex items-center justify-between gap-2 z-30 shrink-0">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => heartRef.current?.triggerBurst(1)}
            disabled={streamEnded}
            className="h-10 px-3 gap-1.5 text-rose-500"
            data-testid="mobile-viewer-heart-btn"
          >
            <Heart className="w-4 h-4 fill-rose-500" />
            <span>Like</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleShare}
            className="h-10 px-3"
            aria-label="Share stream"
          >
            <Share2 className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setMutedAudio((v) => !v)}
            className="h-10 px-3"
            aria-label={mutedAudio ? 'Unmute audio' : 'Mute audio'}
          >
            {mutedAudio ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {isHostViewer && !streamEnded && (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => setEndConfirmOpen(true)}
              disabled={endingStream}
              className="h-10 px-3 gap-1.5 font-semibold"
              data-testid="mobile-watch-end-stream-btn"
            >
              {endingStream ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Square className="w-3.5 h-3.5 fill-current" />
              )}
              <span>End</span>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setMobileChatOpen((v) => !v)}
            className="h-10 px-3 gap-1.5"
            data-testid="mobile-viewer-chat-toggle"
          >
          <MessageSquare className="w-4 h-4" />
          <span>Chat</span>
          {mobileChatOpen ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </Button>
        </div>
      </div>

      <EndStreamConfirmModal
        open={endConfirmOpen}
        onOpenChange={setEndConfirmOpen}
        viewerCount={viewerCount}
        ending={endingStream}
        onConfirmEnd={handleHostEndStream}
      />

      {stream.hostId && (
        <ReportDialog
          open={reportOpen}
          onOpenChange={setReportOpen}
          targetType="user"
          targetId={stream.hostId}
          targetTitle={stream.host ? `@${stream.host.username} (Live: ${stream.title})` : stream.title}
        />
      )}

      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        contentType="live"
        contentId={streamId}
        previewText={stream.title}
      />
    </div>
  );
}
