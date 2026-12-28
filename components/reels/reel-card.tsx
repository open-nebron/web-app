'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { UserPopover } from '@/components/users/user-popover';
import { FeedItemMenu } from '@/components/feed/feed-item-menu';
import { ReasonLabel } from '@/components/feed/reason-label';
import { useProfile } from '@/hooks/use-profile';
import { dismissReasonLabel, isReasonLabelDismissed } from '@/lib/rec-ui-prefs';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import { VideoPlayer } from './video-player';
import { ReelActions } from './reel-actions';
import { ReelFollowButton } from './reel-follow-button';
import { ReelComments } from './reel-comments';
import { useToggleReelLike } from '@/hooks/useReels';
import { socialApi } from '@/lib/social-api';
import { useImpressionBeacon, useViewTracking } from '@/lib/beacons';
import type { AnalyticsSource, ReelItem } from '@/lib/types';

const ReportDialog = dynamic(() => import('@/components/reports/ReportDialog').then((m) => m.ReportDialog), {
  ssr: false,
});

interface ReelCardProps {
  reel: ReelItem;
  index: number;
  isActive: boolean;
  shouldLoad: boolean;
  preloadMode?: 'auto' | 'metadata';
  isMuted: boolean;
  onToggleMute: () => void;
  onPrevReel?: () => void;
  onNextReel?: () => void;
  currentUserId?: string;
  impressionSource?: AnalyticsSource;
}

export const ReelCard = React.memo(function ReelCard({
  reel,
  index,
  isActive,
  shouldLoad,
  preloadMode = 'metadata',
  isMuted,
  onToggleMute,
  onPrevReel,
  onNextReel,
  currentUserId,
  impressionSource = 'feed',
}: ReelCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const { data: myProfile } = useProfile();
  const [commentsOpen, setCommentsOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [reasonDismissed, setReasonDismissed] = React.useState(false);

  React.useEffect(() => {
    setReasonDismissed(isReasonLabelDismissed(reel.id));
  }, [reel.id]);
  const [hiddenByFeedback, setHiddenByFeedback] = React.useState(false);
  const [expandedCaption, setExpandedCaption] = React.useState(false);
  const [captionOverflow, setCaptionOverflow] = React.useState(false);
  const [showHeartBurst, setShowHeartBurst] = React.useState(false);
  const captionRef = React.useRef<HTMLParagraphElement | null>(null);
  const loopsCountRef = React.useRef(0);
  const maxWatchedSecRef = React.useRef(0);
  const activeSinceMsRef = React.useRef<number | null>(null);
  const toggleLike = useToggleReelLike();

  const isOwn = Boolean(currentUserId && currentUserId === reel.authorId);

  const impressionRef = useImpressionBeacon<HTMLDivElement>(
    'reel',
    reel.id,
    impressionSource,
    isActive || shouldLoad
  );
  const viewTracking = useViewTracking('reel', reel.id, {
    active: isActive,
    source: impressionSource,
    totalSeconds: reel.duration || 0,
  });

  React.useEffect(() => {
    if (isActive) {
      loopsCountRef.current = 0;
      maxWatchedSecRef.current = 0;
      activeSinceMsRef.current = Date.now();
    } else if (activeSinceMsRef.current !== null) {
      const elapsedSec = (Date.now() - activeSinceMsRef.current) / 1000;
      const watchedSec = Math.max(maxWatchedSecRef.current, Math.min(elapsedSec, reel.duration || 15));
      const durSec = reel.duration || 15;
      const loops = loopsCountRef.current;
      activeSinceMsRef.current = null;
      if (elapsedSec >= 0.4) {
        void socialApi.recordReelEvent({
          reelId: reel.id,
          authorId: reel.authorId,
          hashtags: (reel as unknown as { hashtags?: string[] }).hashtags,
          watchTimeSec: Number(watchedSec.toFixed(2)),
          durationSec: durSec,
          loops,
          source: impressionSource,
        });
      }
    }
  }, [reel.id, reel.authorId, reel.duration, isActive, impressionSource]);

  React.useEffect(() => {
    const el = captionRef.current;
    if (!el || expandedCaption) return;
    setCaptionOverflow(
      el.scrollHeight > el.clientHeight + 2 || (reel.caption?.length ?? 0) > 85
    );
  }, [reel.caption, expandedCaption]);

  const handleVideoProgress = React.useCallback(
    (currentTime: number, dur: number) => {
      const effectiveDur = dur > 0 ? dur : reel.duration || 0;
      const cumulative = loopsCountRef.current * effectiveDur + currentTime;
      if (cumulative > maxWatchedSecRef.current) {
        maxWatchedSecRef.current = cumulative;
      }
      viewTracking.reportProgress(cumulative, currentTime, effectiveDur);
      if (effectiveDur > 0 && currentTime / effectiveDur >= 0.9) {
        viewTracking.markCompleted();
      }
    },
    [reel.duration, viewTracking]
  );

  const handleLoopComplete = React.useCallback(() => {
    loopsCountRef.current += 1;
    viewTracking.markCompleted();
    if (loopsCountRef.current >= 1) {
      viewTracking.reportReplay();
    }
  }, [viewTracking]);

  const handleDoubleTapLike = React.useCallback(() => {
    setShowHeartBurst(true);
    setTimeout(() => setShowHeartBurst(false), 750);
    if (!reel.likedByMe) {
      toggleLike.mutate({ reelId: reel.id, likedByMe: false });
    }
  }, [reel.id, reel.likedByMe, toggleLike]);

  if (hiddenByFeedback) {
    return null;
  }

  return (
    <div
      ref={impressionRef}
      data-testid={`reel-card-${reel.id}`}
      data-reel-id={reel.id}
      data-reel-index={index}
      data-active={String(isActive)}
      className="snap-start h-[calc(100vh-1.5rem)] min-h-[560px] w-full flex items-center justify-center py-2 px-2 shrink-0"
    >
      <div className="relative h-full w-full max-w-[430px] rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10">
        {/* Top bar overlay: recommendation reason pill & feed feedback menu */}
        <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto min-w-0">
            <ReasonLabel
              label={reel.reasonLabel}
              dismissed={reasonDismissed}
              onDismiss={() => {
                dismissReasonLabel(reel.id);
                setReasonDismissed(true);
              }}
              scoreBreakdown={reel.scoreBreakdown}
              showAdminBreakdown={Boolean(myProfile?.isAdmin)}
              className="bg-black/55 text-white/90 backdrop-blur-sm"
              testId={`reel-rec-reason-${reel.id}`}
            />
          </div>
          {!isOwn && (
            <div className="pointer-events-auto shrink-0">
              <FeedItemMenu
                contentId={reel.id}
                authorId={reel.authorId}
                authorUsername={reel.author.username}
                onHidden={() => setHiddenByFeedback(true)}
                onRestored={() => setHiddenByFeedback(false)}
                onReport={() => setReportOpen(true)}
                triggerClassName="h-8 w-8 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white"
              />
            </div>
          )}
        </div>
        <VideoPlayer
          reelId={reel.id}
          videoUrl={reel.videoUrl}
          thumbnailUrl={reel.thumbnailUrl}
          blurhash={reel.blurhash}
          isActive={isActive}
          shouldLoad={shouldLoad}
          preloadMode={preloadMode}
          isMuted={isMuted}
          onToggleMute={onToggleMute}
          onPrevReel={onPrevReel}
          onNextReel={onNextReel}
          onDoubleTapLike={handleDoubleTapLike}
          onProgress={handleVideoProgress}
          onUserPauseChange={viewTracking.setPaused}
          onLoopComplete={handleLoopComplete}
        />

        {/* Double-tap heart burst animation overlay */}
        <AnimatePresence>
          {showHeartBurst && (
            <motion.div
              key="heart-burst"
              data-testid="reel-heart-burst"
              initial={shouldReduceMotion ? { opacity: 0.9 } : { scale: 0.3, opacity: 0.95 }}
              animate={shouldReduceMotion ? { opacity: 0 } : { scale: [1.3, 1.05, 1.2], opacity: [1, 1, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
            >
              <Heart className="w-20 h-20 fill-rose-500 text-rose-500 drop-shadow-2xl" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Gradient legibility overlay at bottom */}
        <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none z-10" />

        {/* Bottom metadata + action rail */}
        <div className="absolute inset-x-0 bottom-0 z-20 p-4 flex items-end justify-between gap-3 pointer-events-none">
          {/* Left side: author info & caption */}
          <div className="flex-1 min-w-0 text-white pointer-events-auto space-y-2.5 pr-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <UserPopover userId={reel.authorId}>
                  <button
                    type="button"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`View @${reel.author.username} quick profile`}
                    className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                  >
                    <Avatar className="h-9 w-9 border border-white/30">
                      <AvatarImage
                        src={
                          reel.author.avatarUrl
                            ? normalizeStorageUrl(reel.author.avatarUrl)
                            : undefined
                        }
                        alt={reel.author.name || reel.author.username || 'Creator avatar'}
                      />
                      <AvatarFallback className="bg-zinc-800 text-white text-xs">
                        {(reel.author.name || reel.author.username || 'U')[0].toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </UserPopover>
                <Link
                  href={`/${reel.author.username}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-sm font-semibold truncate drop-shadow inline-flex items-center gap-1 hover:underline"
                >
                  @{reel.author.username}
                  <VerifiedBadge verified={reel.author.verified} size="sm" />
                </Link>
              </div>

              {!isOwn && (
                <ReelFollowButton
                  userId={reel.authorId}
                  initialIsFollowing={reel.author.isFollowing}
                />
              )}
            </div>

            {reel.caption && (
              <div className="space-y-0.5">
                <p
                  ref={captionRef}
                  className={cn(
                    'text-sm text-white/95 drop-shadow',
                    expandedCaption ? 'whitespace-pre-line' : 'line-clamp-2'
                  )}
                >
                  {reel.caption}
                </p>
                {captionOverflow && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedCaption((prev) => !prev);
                    }}
                    data-testid={`reel-caption-toggle-${reel.id}`}
                    className="text-xs font-medium text-white/80 hover:text-white"
                  >
                    {expandedCaption ? 'less' : 'more'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right side: interaction bar */}
          <div className="pointer-events-auto">
            <ReelActions
              reel={reel}
              isOwn={isOwn}
              onOpenComments={() => setCommentsOpen(true)}
            />
          </div>
        </div>
      </div>

      <ReelComments
        reelId={reel.id}
        reelAuthorId={reel.authorId}
        open={commentsOpen}
        onOpenChange={setCommentsOpen}
      />

      {!isOwn && (
        <ReportDialog
          open={reportOpen}
          onOpenChange={setReportOpen}
          targetType="post"
          targetId={reel.id}
          targetTitle={`@${reel.author.username}'s reel`}
        />
      )}
    </div>
  );
});
