'use client';

import * as React from 'react';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from './verified-badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLike } from '@/hooks/useLike';
import { useTogglePostSave, useToggleReelSave, useShareContent } from '@/hooks/useSaved';
import { useProfile } from '@/hooks/use-profile';
import { useDeletePost, useEditPost } from '@/hooks/usePosts';
import { useDeleteReel } from '@/hooks/useReels';
import { useImpressionBeacon } from '@/lib/beacons';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import { triggerHaptic } from '@/lib/haptics';
import { toast } from '@/components/ui/use-toast';
import { RichText } from './rich-text';
import { BlurhashImage } from './blurhash-image';
import { FeedItemMenu } from '@/components/feed/feed-item-menu';
import { ReasonLabel } from '@/components/feed/reason-label';
import { dismissReasonLabel, isReasonLabelDismissed } from '@/lib/rec-ui-prefs';
import type { AnalyticsSource, Post } from '@/lib/types';

const Lightbox = dynamic(() => import('./Lightbox').then((m) => m.Lightbox), { ssr: false });
const CommentSheet = dynamic(() => import('./CommentSheet').then((m) => m.CommentSheet), { ssr: false });
const SharePostDialog = dynamic(() => import('./SharePostDialog').then((m) => m.SharePostDialog), { ssr: false });
const ReportDialog = dynamic(() => import('@/components/reports/ReportDialog').then((m) => m.ReportDialog), { ssr: false });
import {
  Bookmark,
  Film,
  Heart,
  MessageCircle,
  Play,
  Share2,
  Trash2,
  MoreHorizontal,
  Copy,
  Send,
  Pencil,
  Loader2,
  X,
  Flag,
  Radio,
} from 'lucide-react';

interface PostCardProps {
  post: Post;
  className?: string;
  onPostClick?: (post: Post) => void;
  disableCommentSheet?: boolean;
  impressionSource?: AnalyticsSource;
  showRecommendationReason?: boolean;
  isFocused?: boolean;
  variant?: 'card' | 'timeline';
}

export const PostCard = React.memo(function PostCard({
  post,
  className,
  onPostClick,
  disableCommentSheet = false,
  impressionSource = 'feed',
  showRecommendationReason = true,
  isFocused = false,
  variant = 'card',
}: PostCardProps) {
  const router = useRouter();
  const { data: myProfile } = useProfile();
  const isReel = post.contentType === 'reel';
  const contentType: 'post' | 'reel' = isReel ? 'reel' : 'post';
  const contentPath = isReel ? `/reels/${post.id}` : `/posts/${post.id}`;

  const deleteMutation = useDeletePost();
  const deleteReelMutation = useDeleteReel();
  const editMutation = useEditPost(post.id);
  const impressionRef = useImpressionBeacon<HTMLElement>(contentType, post.id, impressionSource);

  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isCommentSheetOpen, setIsCommentSheetOpen] = useState(false);
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [isBodyExpanded, setIsBodyExpanded] = useState(false);
  const [isBodyClamped, setIsBodyClamped] = useState(false);
  const [reasonDismissed, setReasonDismissed] = useState(false);

  React.useEffect(() => {
    setReasonDismissed(isReasonLabelDismissed(post.id));
  }, [post.id]);
  const [hiddenByFeedback, setHiddenByFeedback] = useState(false);
  const bodyRef = React.useRef<HTMLParagraphElement | null>(null);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editBody, setEditBody] = useState(post.body);
  const [removeImage, setRemoveImage] = useState(false);

  const { liked, likeCount, isLoading: isLikeLoading, toggleLike } = useLike(
    post.id,
    post.likedByViewer,
    post.likeCount,
    contentType
  );
  const saveMutation = useTogglePostSave();
  const reelSaveMutation = useToggleReelSave();
  const shareMutation = useShareContent();

  const isSaved = Boolean(post.savedByViewer);
  const saveCount = post.saveCount ?? 0;
  const shareCount = post.shareCount ?? 0;

  const isAuthor = myProfile?.userId === post.author.userId;

  const isEdited = React.useMemo(() => {
    if (!post.updatedAt) return false;
    const created = new Date(post.createdAt).getTime();
    const updated = new Date(post.updatedAt).getTime();
    return updated > created + 1000;
  }, [post.createdAt, post.updatedAt]);

  const handleCardClick = (e: React.MouseEvent) => {
    // Prevent navigation if clicking interactive controls or during editing
    if (isEditing) return;
    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('a') ||
      target.closest('input') ||
      target.closest('textarea') ||
      target.closest('[role="menu"]') ||
      target.closest('[role="dialog"]')
    ) {
      return;
    }
    if (onPostClick) {
      onPostClick(post);
    } else {
      router.push(contentPath);
    }
  };

  const handleCommentClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isReel) {
      router.push(contentPath);
    } else if (disableCommentSheet) {
      handleCardClick(e);
    } else {
      setIsCommentSheetOpen(true);
    }
  };

  const handleCopyLink = async (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    const url = `${window.location.origin}${contentPath}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({
        title: 'Link copied',
        description: 'Post link copied to clipboard.',
      });
    } catch {
      toast({
        title: 'Share failed',
        description: 'Could not copy link to clipboard.',
        variant: 'destructive',
      });
    }
    shareMutation.mutate(
      { contentType, contentId: post.id },
      {
        onError: () => {
          toast({
            variant: 'destructive',
            title: 'Share sync failed',
            description: 'Could not record share count.',
          });
        },
      }
    );
  };

  const handleToggleSave = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (isReel) {
      if (reelSaveMutation.isPending) return;
      reelSaveMutation.mutate({ reelId: post.id, currentlySaved: isSaved });
      return;
    }
    if (saveMutation.isPending) return;
    saveMutation.mutate({ postId: post.id, currentlySaved: isSaved });
  };

  const handleOpenShareToChat = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsShareDialogOpen(true);
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (isReel) {
      if (!confirm('Are you sure you want to delete this reel?')) return;
      deleteReelMutation.mutate(post.id);
      return;
    }
    if (!confirm('Are you sure you want to delete this post?')) return;
    deleteMutation.mutate(post.id);
  };

  const handleStartEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditBody(post.body);
    setRemoveImage(false);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditBody(post.body);
    setRemoveImage(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBody.trim() || editMutation.isPending) return;

    editMutation.mutate(
      {
        body: editBody.trim(),
        removeImage: removeImage ? true : undefined,
      },
      {
        onSuccess: () => {
          setIsEditing(false);
        },
      }
    );
  };

  const authorInitials = (post.author.name || post.author.username || 'U')
    .slice(0, 2)
    .toUpperCase();

  const timeAgo = React.useMemo(() => {
    try {
      return formatDistanceToNow(new Date(post.createdAt), { addSuffix: true });
    } catch {
      return '';
    }
  }, [post.createdAt]);

  const hasImage = Boolean(post.imageUrl) && !removeImage;

  React.useEffect(() => {
    const el = bodyRef.current;
    if (!el || isBodyExpanded) return;
    const clampedByMeasure = el.scrollHeight > el.clientHeight + 2;
    const clampedByLines = post.body.split('\n').length > 6 || post.body.length > 320;
    setIsBodyClamped(clampedByMeasure || clampedByLines);
  }, [post.body, isBodyExpanded]);

  if (hiddenByFeedback) {
    return null;
  }

  const resolvedReasonLabel =
    post.reasonLabel ??
    (post.recommendationReason === 'similar_interest'
      ? 'Because you liked similar content'
      : post.recommendationReason === 'trending'
        ? 'Trending now'
        : null);

  return (
    <>
      <article
        ref={impressionRef}
        data-post-id={post.id}
        data-focused={isFocused ? 'true' : undefined}
        onClick={handleCardClick}
        className={cn(
          'transition-colors duration-150',
          variant === 'timeline'
            ? 'px-4 py-3.5 bg-transparent hover:bg-[color:var(--home-surface-subtle)]/50'
            : 'p-4 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] hover:bg-[color:var(--home-surface-subtle)]/55',
          !isEditing && 'cursor-pointer',
          isFocused && 'ring-2 ring-inset ring-ring',
          className
        )}
      >
        {showRecommendationReason && resolvedReasonLabel && !reasonDismissed && (
          <div className="mb-1.5 pl-[52px]">
            <ReasonLabel
              label={resolvedReasonLabel}
              dismissed={reasonDismissed}
              onDismiss={() => {
                dismissReasonLabel(post.id);
                setReasonDismissed(true);
              }}
              scoreBreakdown={post.scoreBreakdown}
              showAdminBreakdown={Boolean(myProfile?.isAdmin)}
              testId={`post-rec-reason-${post.id}`}
            />
          </div>
        )}
        <div className="flex gap-3">
          <Link
            href={`/${post.author.username}`}
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 group"
          >
            <Avatar className="w-10 h-10 transition-opacity group-hover:opacity-85">
              <AvatarImage
                src={post.author.avatarUrl ? normalizeStorageUrl(post.author.avatarUrl) : undefined}
                alt={post.author.username}
              />
              <AvatarFallback>{authorInitials}</AvatarFallback>
            </Avatar>
          </Link>

          <div className="flex-1 min-w-0">
            {/* Header: Author info + timestamp + Options Menu */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <Link
                  href={`/${post.author.username}`}
                  onClick={(e) => e.stopPropagation()}
                  className="font-semibold text-sm hover:underline truncate"
                >
                  {post.author.name || post.author.username}
                </Link>
                <VerifiedBadge verified={post.author.verified} size="sm" />
                <span className="text-xs text-muted-foreground truncate">
                  @{post.author.username}
                </span>
                <span className="text-xs text-muted-foreground">·</span>
                <time
                  dateTime={post.createdAt}
                  className="text-xs text-muted-foreground whitespace-nowrap"
                >
                  {timeAgo}
                </time>
                {post.viaBotId && (
                  <span
                    className="text-[11px] font-medium text-indigo-500 dark:text-indigo-400 whitespace-nowrap"
                    title={`Published via ${post.viaBotName || 'Connected App'}`}
                  >
                    [via {post.viaBotName || 'App'}]
                  </span>
                )}
                {isEdited && (
                  <span className="text-xs text-muted-foreground select-none">
                    · Edited
                  </span>
                )}
              </div>

              {/* Options Dropdown Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <MoreHorizontal className="w-4 h-4" />
                    <span className="sr-only">More options</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={handleCopyLink}>
                    <Copy className="w-4 h-4 mr-2" />
                    Copy link
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleOpenShareToChat}>
                    <Send className="w-4 h-4 mr-2" />
                    Share to chat
                  </DropdownMenuItem>

                  {!isAuthor && (
                    <>
                      <DropdownMenuSeparator />
                      <FeedItemMenu
                        asMenuItems
                        contentId={post.id}
                        authorId={post.author.userId}
                        authorUsername={post.author.username}
                        onHidden={() => setHiddenByFeedback(true)}
                        onRestored={() => setHiddenByFeedback(false)}
                        onReport={!isReel ? () => setIsReportDialogOpen(true) : undefined}
                      />
                    </>
                  )}

                  {isAuthor && (
                    <>
                      <DropdownMenuSeparator />
                      {!isReel && (
                        <DropdownMenuItem onClick={handleStartEdit}>
                          <Pencil className="w-4 h-4 mr-2" />
                          Edit post
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        onClick={() => {
                          const qTitle = (post.body || '').trim().slice(0, 100);
                          router.push(
                            qTitle ? `/live/create?title=${encodeURIComponent(qTitle)}` : '/live/create'
                          );
                        }}
                        data-testid={`post-go-live-${post.id}`}
                      >
                        <Radio className="w-4 h-4 mr-2 text-red-500" />
                        Go live from post
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={handleDelete}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        {isReel ? 'Delete reel' : 'Delete post'}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {/* Post Content / Edit Form */}
            {isEditing ? (
              <form onSubmit={handleSaveEdit} className="mt-3 space-y-3">
                <Textarea
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  rows={3}
                  className="resize-none text-sm w-full bg-background"
                  maxLength={500}
                />

                {post.imageUrl && !removeImage && (
                  <div className="relative inline-block overflow-hidden rounded-lg border border-border/50 max-h-40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={normalizeStorageUrl(post.imageUrl)}
                      alt="Post media"
                      className="max-h-40 object-cover"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setRemoveImage(true)}
                      className="absolute top-2 right-2 h-7 px-2 text-xs bg-black/60 text-white hover:bg-black/80 gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Remove image
                    </Button>
                  </div>
                )}

                {post.imageUrl && removeImage && (
                  <div className="text-xs text-muted-foreground flex items-center gap-2">
                    <span>Image will be removed upon saving.</span>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={() => setRemoveImage(false)}
                    >
                      Undo
                    </Button>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-muted-foreground">
                    {editBody.length} / 500
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCancelEdit}
                      disabled={editMutation.isPending}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!editBody.trim() || editMutation.isPending}
                      className="gap-1.5"
                    >
                      {editMutation.isPending && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      Save
                    </Button>
                  </div>
                </div>
              </form>
            ) : (
              <>
                <div className="mt-2">
                  <p
                    ref={bodyRef}
                    className={cn(
                      'text-sm text-foreground whitespace-pre-wrap break-words leading-relaxed',
                      !isBodyExpanded && 'line-clamp-6'
                    )}
                  >
                    <RichText text={post.body} />
                  </p>
                  {isBodyClamped && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsBodyExpanded((prev) => !prev);
                      }}
                      data-testid={`post-see-more-${post.id}`}
                      className="mt-1 text-xs font-medium text-primary hover:underline"
                    >
                      {isBodyExpanded ? 'Show less' : 'See more'}
                    </button>
                  )}
                </div>

                {/* Reel Video / Thumbnail Preview */}
                {isReel && (post.imageUrl || post.videoUrl) ? (
                  <div className="relative mt-3 overflow-hidden rounded-xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface-subtle)] flex items-center justify-center max-h-[400px]">
                    {post.imageUrl ? (
                      <BlurhashImage
                        src={normalizeStorageUrl(post.imageUrl)}
                        blurhash={post.blurhash}
                        alt={post.body || 'Reel preview'}
                        containerClassName="w-full max-h-[400px]"
                        className="max-h-[400px] w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <video
                        src={normalizeStorageUrl(post.videoUrl)}
                        preload="metadata"
                        muted
                        playsInline
                        className="max-h-[400px] w-full object-cover"
                      />
                    )}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="w-12 h-12 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur-sm border border-white/20">
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      </span>
                    </div>
                    <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                      <Film className="w-3 h-3" />
                      Reel{typeof post.duration === 'number' && post.duration > 0 ? ` · ${Math.round(post.duration)}s` : ''}
                    </span>
                  </div>
                ) : hasImage && post.imageUrl ? (
                  <div
                    className="mt-3 overflow-hidden rounded-xl border border-border/50 bg-muted/20"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsLightboxOpen(true);
                    }}
                  >
                    <BlurhashImage
                      src={normalizeStorageUrl(post.imageUrl)}
                      blurhash={post.blurhash}
                      alt="Post media"
                      containerClassName="w-full min-h-[180px] max-h-[400px]"
                      className="max-h-[400px] w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                ) : null}

                {/* Footer action buttons */}
                <div className="flex items-center gap-6 mt-3.5 pt-1 text-muted-foreground">
                  <button
                    type="button"
                    onClick={(e) => {
                      triggerHaptic('light');
                      toggleLike(e);
                    }}
                    disabled={isLikeLoading}
                    data-testid={`post-like-btn-${post.id}`}
                    className={cn(
                      'flex items-center gap-1.5 text-xs transition-colors hover:text-rose-500 group',
                      liked && 'text-rose-500 font-semibold'
                    )}
                  >
                    <Heart
                      className={cn(
                        'w-4 h-4 transition-colors',
                        liked && 'fill-rose-500 text-rose-500'
                      )}
                    />
                    <span className="sr-only">{liked ? 'Unlike post ' : 'Like post '}</span>
                    <span>{likeCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCommentClick}
                    data-testid={`post-comment-btn-${post.id}`}
                    className="flex items-center gap-1.5 text-xs transition-colors hover:text-primary group"
                  >
                    <MessageCircle className="w-4 h-4 transition-transform group-hover:scale-110" />
                    <span className="sr-only">Open comments </span>
                    <span>{post.commentCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenShareToChat}
                    data-testid={`post-share-btn-${post.id}`}
                    className="flex items-center gap-1.5 text-xs transition-colors hover:text-primary group"
                  >
                    <Share2 className="w-4 h-4 transition-transform group-hover:scale-110" />
                    <span className="sr-only">Share post </span>
                    <span data-testid={`post-share-count-${post.id}`}>
                      {shareCount > 0 ? shareCount : 'Share'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleSave}
                    disabled={saveMutation.isPending || reelSaveMutation.isPending}
                    data-testid={`post-save-btn-${post.id}`}
                    className={cn(
                      'ml-auto flex items-center gap-1.5 text-xs transition-colors hover:text-primary group',
                      isSaved && 'text-primary font-semibold'
                    )}
                  >
                    <Bookmark
                      className={cn(
                        'w-4 h-4 transition-colors',
                        isSaved && 'fill-foreground text-foreground'
                      )}
                    />
                    <span className="sr-only">
                      {isSaved ? `Unsave ${contentType}` : `Save ${contentType}`}
                    </span>
                    {saveCount > 0 && (
                      <span data-testid={`post-save-count-${post.id}`}> {saveCount}</span>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </article>

      {/* Lightbox Modal (posts only) */}
      {!isReel && post.imageUrl && (
        <Lightbox
          src={post.imageUrl}
          alt={`Image by ${post.author.username}`}
          isOpen={isLightboxOpen}
          onClose={() => setIsLightboxOpen(false)}
        />
      )}

      {/* Comments Sheet (posts only) */}
      {!isReel && !disableCommentSheet && (
        <CommentSheet
          post={post}
          isOpen={isCommentSheetOpen}
          onOpenChange={setIsCommentSheetOpen}
        />
      )}

      {/* Share To Chat Dialog */}
      <SharePostDialog
        post={post}
        open={isShareDialogOpen}
        onOpenChange={setIsShareDialogOpen}
      />

      {/* Report Post Dialog (posts only) */}
      {!isReel && (
        <ReportDialog
          open={isReportDialogOpen}
          onOpenChange={setIsReportDialogOpen}
          targetType="post"
          targetId={post.id}
          targetTitle={post.body.slice(0, 50)}
        />
      )}
    </>
  );
});
