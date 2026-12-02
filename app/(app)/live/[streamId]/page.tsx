'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Flag, Loader2, MessageSquare, PanelRightClose, Share2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LiveHeader } from '@/components/live/live-header';
import { LivePlayer } from '@/components/live/live-player';
import { LiveChat } from '@/components/live/live-chat';
import { HeartAnimation } from '@/components/live/heart-animation';
import { ReportDialog } from '@/components/reports/ReportDialog';
import {
  liveApi,
  StreamEndedError,
  StreamFullError,
  type LiveStreamDTO,
} from '@/lib/live-api';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { toast } from '@/components/ui/use-toast';

export default function LiveWatchPage() {
  const params = useParams<{ streamId: string }>();
  const streamId = params?.streamId || '';
  const { subscribeLive, unsubscribeLive } = useWsClient();

  const [stream, setStream] = useState<LiveStreamDTO | null>(null);
  const [viewerCount, setViewerCount] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [streamEnded, setStreamEnded] = useState(false);
  const [streamFull, setStreamFull] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    if (!streamId) return;
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setStreamFull(false);

    (async () => {
      try {
        const meta = await liveApi.getStream(streamId);
        if (cancelled) return;
        setStream(meta);
        setViewerCount(meta.viewerCount);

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
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load stream');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [streamId]);

  useEffect(() => {
    if (!streamId || streamEnded || streamFull || errorMsg) return;
    subscribeLive(streamId);
    return () => unsubscribeLive(streamId);
  }, [streamId, streamEnded, streamFull, errorMsg, subscribeLive, unsubscribeLive]);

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

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (navigator.share) {
        await navigator.share({ title: stream?.title || 'Live on Nebron', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast({ title: 'Stream link copied' });
    } catch {
      // Ignore cancel
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        Joining live broadcast...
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
          This broadcast has reached the maximum concurrent viewer capacity (10,000).
        </p>
      </div>
    );
  }

  if (errorMsg || !stream) {
    return (
      <div className="max-w-lg mx-auto my-16 rounded-xl border p-10 text-center space-y-3 bg-card">
        <h2 className="text-lg font-semibold">Unable to watch stream</h2>
        <p className="text-sm text-muted-foreground">{errorMsg || 'Stream not found.'}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-1rem)] max-w-7xl mx-auto">
      <LiveHeader stream={stream} viewerCount={viewerCount} />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 p-4">
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div className="flex-1 min-h-[340px]">
            <LivePlayer
              token={token}
              livekitUrl={livekitUrl}
              streamEnded={streamEnded}
              hostUsername={stream.host?.username}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-2.5">
            <div className="flex items-center gap-2">
              <HeartAnimation streamId={streamId} disabled={streamEnded} />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="gap-1.5"
                data-testid="live-share-btn"
              >
                <Share2 className="w-4 h-4" />
                Share
              </Button>

              {stream.hostId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setReportOpen(true)}
                  className="gap-1.5 text-muted-foreground hover:text-destructive"
                  data-testid="live-report-btn"
                >
                  <Flag className="w-4 h-4" />
                  Report
                </Button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setChatOpen((v) => !v)}
              className="gap-1.5"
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

        {chatOpen && (
          <div className="w-full lg:w-[340px] h-[360px] lg:h-full shrink-0">
            <LiveChat
              streamId={streamId}
              hostId={stream.hostId}
              disabled={streamEnded}
            />
          </div>
        )}
      </div>

      {stream.hostId && (
        <ReportDialog
          open={reportOpen}
          onOpenChange={setReportOpen}
          targetType="user"
          targetId={stream.hostId}
          targetTitle={stream.host ? `@${stream.host.username} (Live: ${stream.title})` : stream.title}
        />
      )}
    </div>
  );
}
