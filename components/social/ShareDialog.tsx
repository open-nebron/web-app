'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Post, ShareContentType } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from '@/components/ui/use-toast';
import { useConversations } from '@/hooks/use-conversations';
import { useMySpaces, useSpaceDetail } from '@/hooks/useSpaces';
import { useUser } from '@/hooks/use-user';
import type { Conversation } from '@/lib/chat-types';
import type { Space, SpaceChannel } from '@/lib/spaces-api';
import { useShareContent } from '@/hooks/useSaved';
import { sendSmartConversationMessage } from '@/lib/crypto/smart-send';
import {
  buildShareChatMessage,
  buildSocialShareUrls,
  getFallbackShareUrl,
  normalizeShareUrl,
} from '@/lib/share-utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Loader2,
  Users,
  Check,
  Share2,
  Copy,
  MessageCircle,
  Send,
  ExternalLink,
  Hash,
  Megaphone,
  ChevronRight,
  ChevronDown,
  Layers,
} from 'lucide-react';
import { cn, normalizeStorageUrl } from '@/lib/utils';

export interface ShareDialogProps {
  contentType: ShareContentType;
  contentId: string;
  parentId?: string;
  parentType?: 'post' | 'reel';
  previewText?: string;
  title?: string;
  username?: string;
  isPrivate?: boolean;
  customUrl?: string;
  post?: Post | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TRACKABLE_SHARE_TYPES = new Set<ShareContentType>(['post', 'reel', 'comment']);

function ShareConversationRow({
  conv,
  searchQuery,
  isSelected,
  sent,
  sending,
  onSelect,
  onQuickSend,
}: {
  conv: Conversation;
  searchQuery: string;
  isSelected: boolean;
  sent: boolean;
  sending: boolean;
  onSelect: () => void;
  onQuickSend: (displayName: string) => void;
}) {
  const isGroup = conv.kind === 'group';
  const { data: peerUser } = useUser(
    !isGroup && !conv.peerProfile ? conv.peerUserId : undefined
  );
  const resolvedPeer =
    conv.peerProfile ||
    (peerUser
      ? { name: peerUser.name, username: peerUser.username, avatarUrl: peerUser.avatarUrl }
      : undefined);
  const displayName = isGroup
    ? conv.name || 'Unnamed Group'
    : resolvedPeer?.name || resolvedPeer?.username || 'Direct Message';
  const username = !isGroup ? resolvedPeer?.username : undefined;
  const avatarUrl = isGroup ? undefined : resolvedPeer?.avatarUrl;

  if (searchQuery) {
    const hay = `${displayName} ${username || ''}`.toLowerCase();
    if (!hay.includes(searchQuery)) return null;
  }

  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'w-full flex items-center gap-3 p-2 rounded-md text-left transition-colors cursor-pointer',
        isSelected
          ? 'bg-primary/15 border border-primary/40'
          : 'hover:bg-accent/60 border border-transparent'
      )}
    >
      <Avatar className="w-8 h-8 shrink-0">
        <AvatarImage
          src={avatarUrl ? normalizeStorageUrl(avatarUrl) : undefined}
          alt={displayName}
        />
        <AvatarFallback>
          {isGroup ? <Users className="w-4 h-4 text-muted-foreground" /> : initials}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{displayName}</p>
        {username && <p className="text-xs text-muted-foreground truncate">@{username}</p>}
      </div>

      <Button
        type="button"
        size="sm"
        variant={sent ? 'secondary' : 'outline'}
        disabled={sent || sending}
        onClick={(e) => {
          e.stopPropagation();
          onQuickSend(displayName);
        }}
        className="h-7 px-2.5 text-xs gap-1 shrink-0"
      >
        {sending ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : sent ? (
          <>
            <Check className="w-3 h-3 text-emerald-500" />
            <span>Sent</span>
          </>
        ) : (
          <>
            <Send className="w-3 h-3" />
            <span>Send</span>
          </>
        )}
      </Button>
    </div>
  );
}

function ShareServerRow({
  space,
  expanded,
  onToggleExpand,
  sentIds,
  sendingId,
  onSendToChannel,
}: {
  space: Space;
  expanded: boolean;
  onToggleExpand: () => void;
  sentIds: ReadonlySet<string>;
  sendingId: string | null;
  onSendToChannel: (channel: SpaceChannel, spaceName: string) => void;
}) {
  const { data: detail, isLoading } = useSpaceDetail(expanded ? space.id : undefined);
  const textChannels = React.useMemo(() => {
    const list = detail?.channels ?? [];
    return [...list]
      .filter((c) => c.conversationId && (c.kind === 'text' || c.kind === 'announcement'))
      .sort((a, b) => a.position - b.position);
  }, [detail?.channels]);

  return (
    <div className="rounded-md border border-border/50 bg-background/60 overflow-hidden">
      <button
        type="button"
        onClick={onToggleExpand}
        className="w-full flex items-center justify-between gap-2.5 p-2 text-left hover:bg-accent/50 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 text-xs font-bold">
            {space.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{space.name}</p>
            <p className="text-[11px] text-muted-foreground">
              {space.memberCount} {space.memberCount === 1 ? 'member' : 'members'}
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-border/50 px-2.5 py-1.5 space-y-1 bg-muted/20">
          {isLoading ? (
            <div className="py-2 flex justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            </div>
          ) : textChannels.length === 0 ? (
            <p className="text-xs text-muted-foreground py-1.5">No text channels available.</p>
          ) : (
            textChannels.map((ch) => {
              const cid = ch.conversationId!;
              const sent = sentIds.has(cid);
              const sending = sendingId === cid;
              const Icon = ch.kind === 'announcement' ? Megaphone : Hash;
              return (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-2 py-1 text-xs"
                >
                  <span className="flex items-center gap-1.5 truncate font-medium">
                    <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{ch.name}</span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={sent ? 'secondary' : 'outline'}
                    disabled={sent || sending}
                    onClick={() => onSendToChannel(ch, space.name)}
                    className="h-6 px-2 text-[11px] gap-1 shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : sent ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Sent</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3 h-3" />
                        <span>Send</span>
                      </>
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export function ShareDialog({
  contentType,
  contentId,
  parentId,
  parentType,
  previewText,
  title,
  username,
  isPrivate,
  customUrl,
  post,
  open,
  onOpenChange,
}: ShareDialogProps) {
  const shouldReduceMotion = useReducedMotion();
  const touchStartYRef = React.useRef<number | null>(null);
  const queryClient = useQueryClient();
  const { data: conversations = [], isLoading: isLoadingConvs } = useConversations();
  const { data: mySpaces = [], isLoading: isLoadingSpaces } = useMySpaces();
  const shareMutation = useShareContent();

  const [destTab, setDestTab] = React.useState<'chats' | 'servers'>('chats');
  const [search, setSearch] = React.useState('');
  const [note, setNote] = React.useState('');
  const [selectedConvId, setSelectedConvId] = React.useState<string | null>(null);
  const [expandedSpaceId, setExpandedSpaceId] = React.useState<string | null>(null);
  const [sentIds, setSentIds] = React.useState<Set<string>>(new Set());
  const [sendingConvId, setSendingConvId] = React.useState<string | null>(null);
  const [isSending, setIsSending] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const fallbackOptions = React.useMemo(
    () => ({ parentId, parentType, username, isPrivate, customUrl }),
    [parentId, parentType, username, isPrivate, customUrl]
  );

  const [canonicalUrl, setCanonicalUrl] = React.useState(() =>
    getFallbackShareUrl(contentType, contentId, fallbackOptions)
  );

  React.useEffect(() => {
    if (open && contentId) {
      setCanonicalUrl(getFallbackShareUrl(contentType, contentId, fallbackOptions));
      setDestTab('chats');
      setSearch('');
      setNote('');
      setSelectedConvId(null);
      setExpandedSpaceId(null);
      setSentIds(new Set());
      setSendingConvId(null);
      setCopied(false);
    }
  }, [open, contentType, contentId, fallbackOptions]);

  const normalizedSearch = search.trim().toLowerCase();
  const filteredSpaces = React.useMemo(() => {
    if (!normalizedSearch) return mySpaces;
    return mySpaces.filter((s) => s.name.toLowerCase().includes(normalizedSearch));
  }, [mySpaces, normalizedSearch]);

  const resolvedPreview = previewText ?? post?.body;
  const resolvedUsername = username ?? post?.author?.username;

  const socialUrls = React.useMemo(
    () => buildSocialShareUrls(canonicalUrl, resolvedPreview || title),
    [canonicalUrl, resolvedPreview, title]
  );

  const ensureTrackedUrl = async (): Promise<string> => {
    if (!contentId || !TRACKABLE_SHARE_TYPES.has(contentType)) return canonicalUrl;
    try {
      const res = await shareMutation.mutateAsync({ contentType, contentId });
      if (res?.url) {
        const normalized = normalizeShareUrl(res.url, canonicalUrl);
        setCanonicalUrl(normalized);
        return normalized;
      }
    } catch {
      // Fallback safely to client canonical URL if offline/rate-limited
    }
    return canonicalUrl;
  };

  const handleSendToConversation = async (
    conversationId: string,
    recipientLabel?: string,
    closeAfterSend = false
  ) => {
    if (!conversationId || !contentId || isSending) return;
    try {
      setIsSending(true);
      setSendingConvId(conversationId);
      const trackedUrl = await ensureTrackedUrl();
      const messageBody = buildShareChatMessage({
        contentType,
        canonicalUrl: trackedUrl,
        title,
        previewText: resolvedPreview,
        username: resolvedUsername,
        note,
      });

      await sendSmartConversationMessage({
        conversationId,
        body: messageBody,
        conversationsHint: conversations,
      });
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      setSentIds((prev) => new Set(prev).add(conversationId));

      toast({
        title: recipientLabel ? `Sent to ${recipientLabel}` : 'Shared to chat',
        description: 'Shared inside Nebron.',
      });

      if (closeAfterSend) {
        setSelectedConvId(null);
        setSearch('');
        onOpenChange(false);
      }
    } catch (error: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not share',
        description: error instanceof Error ? error.message : 'Failed to send message.',
      });
    } finally {
      setIsSending(false);
      setSendingConvId(null);
    }
  };

  const handleCopyLink = async () => {
    if (shareMutation.isPending) return;
    const urlToCopy = await ensureTrackedUrl();
    const copyValue = contentType === 'message' ? resolvedPreview || urlToCopy : urlToCopy;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(copyValue);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({
        title: contentType === 'message' ? 'Message copied' : 'Link copied',
        description: copyValue,
      });
    } catch {
      toast({
        title: 'Link ready',
        description: copyValue,
      });
    }
  };

  const handleSocialClick = () => {
    if (!contentId || !TRACKABLE_SHARE_TYPES.has(contentType) || shareMutation.isPending) return;
    shareMutation.mutate({ contentType, contentId });
  };

  const handleShareToChat = async () => {
    if (!selectedConvId) return;
    await handleSendToConversation(selectedConvId, undefined, true);
  };

  const handleNativeExternalShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    const trackedUrl = await ensureTrackedUrl();
    try {
      await navigator.share({
        title: title || contentTitle,
        text: resolvedPreview ? cleanTitleSnippet(resolvedPreview) : undefined,
        url: trackedUrl || undefined,
      });
    } catch {
      // Cancelled
    }
  };

  const handleOpenChange = (val: boolean) => {
    if (!val) {
      setSelectedConvId(null);
      setSearch('');
      setNote('');
      setCopied(false);
    }
    onOpenChange(val);
  };

  const contentTitle =
    contentType === 'channel'
      ? `Share channel · ${title || 'Nebron'}`
      : contentType === 'space_invite'
      ? `Share Server${title ? `: ${title}` : ''}`
      : contentType === 'group_invite'
      ? `Share Group${title ? `: ${title}` : ''}`
      : contentType === 'profile'
      ? 'Share Profile'
      : contentType === 'story'
      ? 'Share Story'
      : contentType === 'message'
      ? 'Share Message'
      : contentType === 'live'
      ? 'Share Live Stream'
      : contentType === 'reel'
      ? 'Share Reel'
      : contentType === 'comment'
      ? 'Share Comment'
      : 'Share Post';

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-sm:left-0 max-sm:bottom-0 max-sm:top-auto max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none sm:max-w-md overflow-hidden z-[60]"
        data-testid="share-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <motion.div
          initial={shouldReduceMotion ? false : { y: 24, opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="space-y-3.5"
        >
          <DialogHeader
            className="touch-none select-none"
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartYRef.current !== null) {
                const dy = (e.changedTouches[0]?.clientY ?? 0) - touchStartYRef.current;
                if (dy > 60) {
                  onOpenChange(false);
                }
              }
              touchStartYRef.current = null;
            }}
          >
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-1 sm:hidden" />
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-primary" />
              {contentTitle}
            </DialogTitle>
            <DialogDescription>
              Send in Nebron first to chats or server channels, or copy &amp; share externally.
            </DialogDescription>
          </DialogHeader>

          {/* In-App Share First: Chats & Servers */}
          <div className="space-y-2.5">
            <Input
              placeholder="Add a note (optional)..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={240}
              className="h-8 text-xs"
            />

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setDestTab('chats')}
                className={cn(
                  'rounded-md py-1.5 text-xs font-semibold transition-colors',
                  destTab === 'chats'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Send to Chats
              </button>
              <button
                type="button"
                onClick={() => setDestTab('servers')}
                className={cn(
                  'rounded-md py-1.5 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5',
                  destTab === 'servers'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Layers className="w-3.5 h-3.5" />
                Send to Servers
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                placeholder={
                  destTab === 'chats' ? 'Search people or groups...' : 'Search servers...'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1 border rounded-lg p-1.5 bg-muted/20">
              {destTab === 'chats' ? (
                isLoadingConvs ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="text-center py-6 text-xs text-muted-foreground">
                    No conversations found.
                  </div>
                ) : (
                  conversations.map((conv) => (
                    <ShareConversationRow
                      key={conv.id}
                      conv={conv}
                      searchQuery={normalizedSearch}
                      isSelected={selectedConvId === conv.id}
                      sent={sentIds.has(conv.id)}
                      sending={sendingConvId === conv.id}
                      onSelect={() => setSelectedConvId(conv.id)}
                      onQuickSend={(name) => void handleSendToConversation(conv.id, name, false)}
                    />
                  ))
                )
              ) : isLoadingSpaces ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : filteredSpaces.length === 0 ? (
                <div className="text-center py-6 text-xs text-muted-foreground">
                  No servers found.
                </div>
              ) : (
                filteredSpaces.map((sp) => (
                  <ShareServerRow
                    key={sp.id}
                    space={sp}
                    expanded={expandedSpaceId === sp.id}
                    onToggleExpand={() =>
                      setExpandedSpaceId((curr) => (curr === sp.id ? null : sp.id))
                    }
                    sentIds={sentIds}
                    sendingId={sendingConvId}
                    onSendToChannel={(ch, spaceName) => {
                      if (!ch.conversationId) return;
                      void handleSendToConversation(
                        ch.conversationId,
                        `${spaceName} #${ch.name}`,
                        false
                      );
                    }}
                  />
                ))
              )}
            </div>
          </div>

          {/* Secondary: Canonical Link & Copy */}
          {canonicalUrl ? (
            <div className="space-y-1.5 pt-2 border-t">
              <label className="text-xs font-medium text-muted-foreground">Share link</label>
              <div className="flex items-center gap-2">
                <Input
                  value={canonicalUrl}
                  readOnly
                  data-testid="share-link-input"
                  className="text-xs font-mono bg-muted/40 h-8"
                  onClick={(e) => e.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant={copied ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={handleCopyLink}
                  data-testid="share-copy-link-btn"
                  className="shrink-0 h-8 gap-1.5"
                >
                  {shareMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Copied' : 'Copy link'}
                </Button>
              </div>
            </div>
          ) : null}

          {/* External Share */}
          {canonicalUrl ? (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Share externally</label>
              <div className={cn('grid gap-2', canNativeShare ? 'grid-cols-4' : 'grid-cols-3')}>
                <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                  <a
                    href={socialUrls.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleSocialClick}
                    data-testid="share-whatsapp-link"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                    WhatsApp
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                  <a
                    href={socialUrls.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleSocialClick}
                    data-testid="share-telegram-link"
                  >
                    <Send className="w-3.5 h-3.5 text-sky-500" />
                    Telegram
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs">
                  <a
                    href={socialUrls.twitter}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleSocialClick}
                    data-testid="share-twitter-link"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Twitter / X
                  </a>
                </Button>
                {canNativeShare && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleNativeExternalShare}
                    className="gap-1.5 text-xs"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    More
                  </Button>
                )}
              </div>
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSending}>
              Close
            </Button>
            {destTab === 'chats' && (
              <Button
                onClick={handleShareToChat}
                disabled={!selectedConvId || isSending}
                data-testid="share-send-to-chat-btn"
                className="gap-2"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  'Send to Chat'
                )}
              </Button>
            )}
          </DialogFooter>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}

function cleanTitleSnippet(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 140);
}
