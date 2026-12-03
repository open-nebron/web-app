'use client';

import React, { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { Skeleton } from '@/components/ui/skeleton';
import { FollowButton } from '@/components/social/FollowButton';
import { HashtagFollowButton } from '@/components/hashtag/follow-button';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { splitBoldHighlight } from '@/lib/search-utils';
import { spacesApi, type DiscoverSpaceItem } from '@/lib/spaces-api';
import { normalizeStorageUrl, cn } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';
import type { Post, ReelItem, TrendingHashtag, UserFollowItem } from '@/lib/types';
import { formatCompactViewerCount, type LiveStreamDTO } from '@/lib/live-api';
import {
  Eye,
  FileText,
  Film,
  Hash,
  Heart,
  Layers,
  Lock,
  Play,
  Radio,
  Search,
  Users,
} from 'lucide-react';

export function BoldHighlightedText({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const segments = splitBoldHighlight(text, query);
  return (
    <>
      {segments.map((seg, i) =>
        seg.highlight ? (
          <strong key={i} className="font-bold text-foreground">
            {seg.text}
          </strong>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}

export function SearchResultsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-2 p-2">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-3 p-3 rounded-lg border bg-card/50"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Skeleton className="w-10 h-10 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <Skeleton className="h-8 w-20 rounded-md shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function SearchEmptyState({ query }: { query: string }) {
  return (
    <div className="min-h-[260px] flex flex-col items-center justify-center text-center px-4 py-10 space-y-2">
      <Search className="w-12 h-12 text-muted-foreground" />
      <p className="text-lg font-medium text-foreground">
        No results for &lsquo;{query}&rsquo;
      </p>
      <p className="text-sm text-muted-foreground max-w-sm text-center">
        Try searching for people, hashtags, or posts
      </p>
    </div>
  );
}

export function UserSearchRow({
  user,
  query,
  active,
  onSelect,
}: {
  user: UserFollowItem;
  query: string;
  active?: boolean;
  onSelect: () => void;
}) {
  const displayName = user.name || user.username;
  const initials = (displayName[0] || 'U').toUpperCase();
  const avatarSrc = user.avatarUrl ? normalizeStorageUrl(user.avatarUrl) : undefined;

  return (
    <div
      role="option"
      aria-selected={Boolean(active)}
      onClick={onSelect}
      className={cn(
        'w-full flex items-center justify-between gap-3 p-3 rounded-lg cursor-pointer transition-colors',
        active ? 'bg-accent' : 'hover:bg-accent/60'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Avatar className="w-10 h-10 border border-border/50 shrink-0">
          <AvatarImage src={avatarSrc} alt={user.username} />
          <AvatarFallback className="text-xs font-semibold">{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-sm font-medium text-foreground truncate">
              <BoldHighlightedText text={displayName} query={query} />
            </span>
            <VerifiedBadge verified={user.verified} size="sm" />
            {user.isPrivate && (
              <Lock className="w-3 h-3 text-muted-foreground shrink-0" aria-label="Private account" />
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate">
            @<BoldHighlightedText text={user.username} query={query} />
          </p>
        </div>
      </div>

      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
        <FollowButton
          userId={user.userId}
          initialIsFollowing={Boolean(user.isFollowedByViewer)}
          initialFollowerCount={user.followerCount ?? 0}
          followSource="search"
          size="sm"
        />
      </div>
    </div>
  );
}

export function PostSearchRow({
  post,
  query,
  active,
  onSelect,
}: {
  post: Post;
  query: string;
  active?: boolean;
  onSelect: () => void;
}) {
  const relTime = post.createdAt
    ? formatDistanceToNow(new Date(post.createdAt), { addSuffix: true })
    : '';
  const thumb = post.imageUrl ? normalizeStorageUrl(post.imageUrl) : null;

  return (
    <button
      type="button"
      role="option"
      aria-selected={Boolean(active)}
      onClick={onSelect}
      className={cn(
        'w-full flex items-start gap-3 p-3 rounded-lg transition-colors text-left',
        active ? 'bg-accent' : 'hover:bg-accent/60'
      )}
    >
      {thumb ? (
        <OptimizedImage
          src={thumb}
          alt="Post attachment"
          width={48}
          height={48}
          sizes="48px"
          className="w-12 h-12 rounded-md object-cover border shrink-0 bg-muted"
        />
      ) : (
        <div className="w-10 h-10 rounded-md bg-muted flex items-center justify-center shrink-0 text-muted-foreground">
          <FileText className="w-4 h-4" />
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm text-foreground line-clamp-2">
          <BoldHighlightedText text={post.body} query={query} />
        </p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground/80">@{post.author.username}</span>
          {relTime && <span>{relTime}</span>}
          <span className="inline-flex items-center gap-1 ml-auto">
            <Heart className="w-3 h-3" /> {post.likeCount}
          </span>
        </div>
      </div>
    </button>
  );
}

export function ReelSearchRow({
  reel,
  query,
  active,
  onSelect,
}: {
  reel: ReelItem;
  query: string;
  active?: boolean;
  onSelect: () => void;
}) {
  const poster = reel.thumbnailUrl ? normalizeStorageUrl(reel.thumbnailUrl) : null;

  return (
    <button
      type="button"
      role="option"
      aria-selected={Boolean(active)}
      onClick={onSelect}
      className={cn(
        'w-full flex items-center gap-3 p-3 rounded-lg transition-colors text-left',
        active ? 'bg-accent' : 'hover:bg-accent/60'
      )}
    >
      <div className="relative w-10 h-14 rounded-md overflow-hidden bg-muted border shrink-0 flex items-center justify-center">
        {poster ? (
          <OptimizedImage
            src={poster}
            alt={reel.caption || 'Reel'}
            fill
            sizes="48px"
            className="w-full h-full object-cover"
          />
        ) : (
          <Film className="w-4 h-4 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm text-foreground line-clamp-2">
          <BoldHighlightedText text={reel.caption || 'Reel video'} query={query} />
        </p>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>@{reel.author.username}</span>
          <span className="inline-flex items-center gap-1">
            <Play className="w-3 h-3" /> {reel.viewCount} views
          </span>
        </div>
      </div>
    </button>
  );
}

export function HashtagSearchRow({
  item,
  query,
  active,
  onSelect,
}: {
  item: TrendingHashtag;
  query: string;
  active?: boolean;
  onSelect: () => void;
}) {
  return (
    <div
      role="option"
      aria-selected={Boolean(active)}
      onClick={onSelect}
      className={cn(
        'w-full flex items-center justify-between gap-3 p-3 rounded-lg cursor-pointer transition-colors',
        active ? 'bg-accent' : 'hover:bg-accent/60'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Hash className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground truncate">
            #<BoldHighlightedText text={item.tag} query={query.replace(/^#/, '')} />
          </p>
          <p className="text-xs text-muted-foreground">
            {item.postCount > 0 ? `${item.postCount} ${item.postCount === 1 ? 'post' : 'posts'}` : 'Explore hashtag'}
          </p>
        </div>
      </div>

      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
        <HashtagFollowButton tag={item.tag} initialFollowed={false} />
      </div>
    </div>
  );
}

export function SpaceSearchRow({
  space,
  query,
  active,
  onSelect,
}: {
  space: DiscoverSpaceItem;
  query: string;
  active?: boolean;
  onSelect: () => void;
}) {
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(space.joined);
  const [pending, setPending] = useState(Boolean(space.pendingRequest));
  const iconSrc = space.iconUrl ? normalizeStorageUrl(space.iconUrl) : undefined;

  const handleJoinClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (joined) {
      onSelect();
      return;
    }
    try {
      setJoining(true);
      const res = await spacesApi.requestJoinSpace(space.id);
      if (res.joined || res.alreadyMember) {
        setJoined(true);
        toast({ title: `Joined ${space.name}` });
      } else {
        setPending(true);
        toast({ title: 'Join request sent' });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not join space',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div
      role="option"
      aria-selected={Boolean(active)}
      onClick={onSelect}
      className={cn(
        'w-full flex items-center justify-between gap-3 p-3 rounded-lg cursor-pointer transition-colors',
        active ? 'bg-accent' : 'hover:bg-accent/60'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Avatar className="w-10 h-10 rounded-lg border border-border/50 shrink-0">
          <AvatarImage src={iconSrc} alt={space.name} />
          <AvatarFallback className="rounded-lg bg-primary/10 text-primary">
            <Layers className="w-4 h-4" />
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="flex items-center gap-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">
              <BoldHighlightedText text={space.name} query={query} />
            </p>
            <VerifiedBadge verified={space.verified} size="sm" />
          </div>
          <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
            <Users className="w-3 h-3" />
            {space.memberCount} {space.memberCount === 1 ? 'member' : 'members'}
          </p>
        </div>
      </div>

      <Button
        type="button"
        size="sm"
        variant={joined || pending ? 'outline' : 'default'}
        disabled={joining || pending}
        onClick={handleJoinClick}
        className="shrink-0 h-8 text-xs"
      >
        {joined ? 'Open' : pending ? 'Requested' : joining ? 'Joining...' : 'Join'}
      </Button>
    </div>
  );
}

export function LiveSearchRow({
  stream,
  query,
  active,
  onSelect,
}: {
  stream: LiveStreamDTO;
  query: string;
  active?: boolean;
  onSelect: () => void;
}) {
  const host = stream.host;
  const hostName = host?.name || host?.username || 'Host';

  return (
    <div
      role="option"
      aria-selected={Boolean(active)}
      onClick={onSelect}
      data-testid={`live-search-row-${stream.id}`}
      className={cn(
        'w-full flex items-center justify-between gap-3 p-3 rounded-lg cursor-pointer transition-colors',
        active ? 'bg-accent' : 'hover:bg-accent/60'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Avatar className="w-10 h-10 ring-2 ring-red-500 shrink-0">
          <AvatarImage src={host?.avatarUrl || undefined} alt={hostName} />
          <AvatarFallback className="text-xs font-bold">
            {hostName.slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white shrink-0">
              <Radio className="w-2.5 h-2.5 animate-pulse" />
              LIVE
            </span>
            <p className="text-sm font-medium text-foreground truncate">
              <BoldHighlightedText text={stream.title} query={query} />
            </p>
          </div>
          <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5 mt-0.5">
            <span>@{host?.username || 'host'}</span>
            {host?.verified && <VerifiedBadge size="sm" />}
            <span>•</span>
            <span className="capitalize">{stream.category}</span>
          </p>
        </div>
      </div>

      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums shrink-0">
        <Eye className="w-3.5 h-3.5 text-muted-foreground" />
        {formatCompactViewerCount(stream.viewerCount)}
      </span>
    </div>
  );
}
