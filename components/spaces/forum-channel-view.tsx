'use client';

import React, { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Loader2, MessageSquare, MessageSquareText, Plus, Tag } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '@/lib/chat-api';
import type { SpaceThread } from '@/lib/chat-types';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';

interface ForumChannelViewProps {
  conversationId: string;
  channelName: string;
  canSendMessages: boolean;
  activeThreadId?: string;
  onSelectThread: (thread: SpaceThread) => void;
}

export function ForumChannelView({
  conversationId,
  channelName,
  canSendMessages,
  activeThreadId,
  onSelectThread,
}: ForumChannelViewProps) {
  const queryClient = useQueryClient();
  const [selectedTag, setSelectedTag] = useState<string | undefined>(undefined);
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postTagsRaw, setPostTagsRaw] = useState('');
  const [creating, setCreating] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['chat', 'forum-threads', conversationId, selectedTag || 'all'],
    queryFn: () =>
      chatApi.listForumThreads(conversationId, {
        tag: selectedTag,
        limit: 30,
        offset: 0,
      }),
    enabled: Boolean(conversationId),
    staleTime: 10 * 1000,
  });

  const threads = data?.threads || [];
  const availableTags = data?.availableTags || [];

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim()) return;
    setCreating(true);
    try {
      const tags = Array.from(
        new Set(
          postTagsRaw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        )
      ).slice(0, 10);

      const res = await chatApi.createForumThread(conversationId, {
        title: postTitle.trim(),
        body: postBody.trim(),
        tags,
      });
      setPostTitle('');
      setPostBody('');
      setPostTagsRaw('');
      setNewPostOpen(false);
      queryClient.invalidateQueries({ queryKey: ['chat', 'forum-threads', conversationId] });
      onSelectThread(res.thread);
      toast({ title: 'Forum post created' });
    } catch (err: unknown) {
      const errObj = err as { data?: { error?: { message?: string; retryAfterSeconds?: number } }; message?: string };
      toast({
        variant: 'destructive',
        title: 'Could not create post',
        description: errObj?.data?.error?.message || errObj?.message || 'Failed to create post',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-background/50 p-4 space-y-4">
      {/* Toolbar: Tag Filters + New Post */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={!selectedTag ? 'default' : 'outline'}
            size="sm"
            className="h-7 text-xs"
            onClick={() => setSelectedTag(undefined)}
          >
            All Posts
          </Button>
          {availableTags.map((tag) => (
            <Button
              key={tag}
              type="button"
              variant={selectedTag === tag ? 'default' : 'outline'}
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => setSelectedTag(selectedTag === tag ? undefined : tag)}
            >
              <Tag className="w-3 h-3" />
              {tag}
            </Button>
          ))}
        </div>

        {canSendMessages && (
          <Button
            type="button"
            size="sm"
            onClick={() => setNewPostOpen(true)}
            data-testid="forum-new-post-btn"
            className="gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Post
          </Button>
        )}
      </div>

      {/* Thread cards */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-sm text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading forum posts...
        </div>
      ) : threads.length === 0 ? (
        <div className="border rounded-xl bg-card p-10 text-center space-y-2">
          <MessageSquareText className="w-8 h-8 text-muted-foreground mx-auto" />
          <h3 className="font-semibold text-sm">No forum posts yet in #{channelName}</h3>
          <p className="text-xs text-muted-foreground">
            Start a structured discussion topic with optional tags.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {threads.map((t) => {
            const authorLabel = t.author?.name || t.author?.username || t.createdBy.slice(0, 8);
            const replyCount = Math.max(0, t.messageCount - 1);
            const isSelected = activeThreadId === t.threadConversationId;
            return (
              <button
                key={t.threadConversationId}
                type="button"
                onClick={() => onSelectThread(t)}
                data-testid={`forum-card-${t.threadConversationId}`}
                className={cn(
                  'w-full text-left border rounded-xl bg-card p-4 transition-all hover:border-primary/50 hover:shadow-sm space-y-2',
                  isSelected && 'border-primary ring-1 ring-primary/30'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-sm text-foreground truncate">
                        {t.title || 'Untitled Discussion'}
                      </h3>
                      {t.archivedAt && (
                        <Badge variant="secondary" className="text-[10px]">
                          Archived
                        </Badge>
                      )}
                      {t.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="text-[10px]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    {t.starterMessage?.body && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {t.starterMessage.body}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{replyCount}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-[11px] text-muted-foreground">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Avatar className="w-4 h-4 border">
                      {t.author?.avatarUrl && (
                        <AvatarImage src={normalizeStorageUrl(t.author.avatarUrl)} alt={authorLabel} />
                      )}
                      <AvatarFallback className="text-[8px]">
                        {(authorLabel[0] || 'U').toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-medium text-foreground/85 truncate">{authorLabel}</span>
                    <VerifiedBadge verified={Boolean(t.author?.verified)} size="sm" />
                    <span>·</span>
                    <span>{formatDistanceToNow(new Date(t.lastMessageAt), { addSuffix: true })}</span>
                  </div>

                  {t.participants.length > 0 && (
                    <div className="flex -space-x-1.5 shrink-0">
                      {t.participants.slice(0, 4).map((p) => (
                        <Avatar key={p.userId} className="w-4 h-4 border border-card">
                          {p.avatarUrl && (
                            <AvatarImage src={normalizeStorageUrl(p.avatarUrl)} alt={p.username} />
                          )}
                          <AvatarFallback className="text-[8px]">
                            {(p.name?.[0] || p.username[0] || 'U').toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* New Forum Post Modal */}
      <Dialog open={newPostOpen} onOpenChange={setNewPostOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Forum Post</DialogTitle>
            <DialogDescription>
              Create a new topic in #{channelName}. Replies will be organized in a thread.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePost} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="forum-post-title">Title</Label>
              <Input
                id="forum-post-title"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="What is your topic about?"
                maxLength={100}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="forum-post-body">Message</Label>
              <Textarea
                id="forum-post-body"
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                placeholder="Share details, questions, or ideas..."
                maxLength={2000}
                rows={4}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="forum-post-tags">Tags (comma separated, optional)</Label>
              <Input
                id="forum-post-tags"
                value={postTagsRaw}
                onChange={(e) => setPostTagsRaw(e.target.value)}
                placeholder="help, bug, showcase"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewPostOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Post Topic
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
