'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Film, MessageCircle, Plus, Send, Loader2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useReel } from '@/hooks/useReels';
import { useCreateComment } from '@/hooks/useComments';
import { ReelsFeed } from '@/components/reels/reels-feed';
import { ReelUploader } from '@/components/reels/reel-uploader';
import { CommentList } from '@/components/social/comment-list';
import { MoreLikeThis } from '@/components/social/MoreLikeThis';

export default function ReelDetailPage() {
  const params = useParams();
  const reelId = typeof params?.id === 'string' ? params.id : '';
  const { data: reel, isLoading, isError } = useReel(reelId);
  const [uploaderOpen, setUploaderOpen] = React.useState(false);
  const [showSideComments, setShowSideComments] = React.useState(true);
  const [commentBody, setCommentBody] = React.useState('');
  const addComment = useCreateComment(reelId, 'reel');

  const handleSideCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed || addComment.isPending) return;
    await addComment.mutateAsync({ body: trimmed });
    setCommentBody('');
  };

  if (isLoading) {
    return (
      <div className="h-screen w-full bg-zinc-950 flex items-center justify-center px-4">
        <Skeleton className="w-full max-w-[420px] aspect-[9/16] max-h-[82vh] rounded-2xl bg-zinc-900" />
      </div>
    );
  }

  if (isError || !reel) {
    return (
      <div className="min-h-[400px] h-screen w-full bg-zinc-950 flex flex-col items-center justify-center text-white gap-4 px-4 md:px-6 text-center">
        <Film className="w-12 h-12 text-muted-foreground" />
        <div className="space-y-1">
          <h1 className="text-lg font-medium">Reel unavailable</h1>
          <p className="text-sm text-zinc-400 max-w-sm">
            This reel may have been deleted or you do not have permission to view it.
          </p>
        </div>
        <Button asChild variant="secondary">
          <Link href="/reels">Back to Reels</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-zinc-950 text-white overflow-y-auto">
      <div className="flex flex-col lg:flex-row min-h-[84vh]">
        <div className="relative flex-1 min-h-[82vh] overflow-hidden">
          <div className="absolute top-3 left-4 right-4 z-30 flex items-center justify-between pointer-events-none">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="pointer-events-auto rounded-full bg-black/50 text-white hover:bg-black/70 border border-white/10 backdrop-blur-sm"
            >
              <Link href="/reels" className="gap-1.5">
                <ArrowLeft className="w-4 h-4" />
                All Reels
              </Link>
            </Button>

            <div className="flex items-center gap-2 pointer-events-auto">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowSideComments((v) => !v)}
                className="hidden lg:inline-flex rounded-full bg-black/50 text-white hover:bg-black/70 border border-white/10 backdrop-blur-sm gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                Comments ({reel.commentCount})
              </Button>
              <Button
                size="sm"
                onClick={() => setUploaderOpen(true)}
                data-testid="upload-reel-btn"
                className="rounded-full shadow-lg gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Upload Reel
              </Button>
            </div>
          </div>

          <ReelsFeed initialReel={reel} onOpenUploader={() => setUploaderOpen(true)} />
        </div>

        {/* Desktop side panel comments sheet (inline replies supported) */}
        {showSideComments && (
          <aside
            data-testid="reel-desktop-comments-panel"
            className="hidden lg:flex lg:w-96 shrink-0 flex-col border-l border-border bg-background text-foreground h-[84vh]"
          >
            <div className="px-4 py-3 border-b font-medium text-sm flex items-center justify-between">
              <span>Comments ({reel.commentCount})</span>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
              <CommentList postId={reel.id} postAuthorId={reel.authorId} targetType="reel" />
            </div>
            <form onSubmit={handleSideCommentSubmit} className="p-3 border-t flex items-center gap-2 bg-muted/20">
              <Input
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                maxLength={300}
                placeholder="Add a comment..."
                className="flex-1"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Post comment"
                disabled={!commentBody.trim() || addComment.isPending}
              >
                {addComment.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </form>
          </aside>
        )}
      </div>

      <div className="max-w-3xl mx-auto px-4 md:px-6 py-6">
        <MoreLikeThis contentType="reel" contentId={reel.id} />
      </div>

      <ReelUploader open={uploaderOpen} onOpenChange={setUploaderOpen} />
    </div>
  );
}
