'use client';

import * as React from 'react';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Globe, HardDrive, Link2, MapPin, Pencil, Sparkles, Flag, Plus, Users } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { useChatStore } from '@/lib/chat-store';
import {
  PresenceStatusIcon,
  getPresenceLabel,
  resolveEffectivePresenceState,
} from '@/components/chat/presence-dot';
import { Button } from '@/components/ui/button';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FollowButton } from '@/components/social/FollowButton';
import { ProfileQrDialog } from '@/components/social/profile-qr-dialog';
import { ReportDialog } from '@/components/reports/ReportDialog';
import { StoryComposer } from '@/components/stories/story-composer';
import { StoryViewer } from '@/components/stories/story-viewer';
import { CrystelModal } from '@/components/plans/crystel-modal';
import { CrystalBadge } from '@/components/plans/crystal-badge';
import { useUserStories } from '@/hooks/useStories';
import { socialApi } from '@/lib/social-api';
import { exploreApi } from '@/lib/explore-api';
import { locationApi, type ProfileLocationData } from '@/lib/location-api';
import type { UserFollowItem, UserProfile, UserProfileStats } from '@/lib/types';
import { cn, normalizeStorageUrl } from '@/lib/utils';

interface ProfileHeaderProps {
  profile: UserProfile;
  isOwnProfile?: boolean;
  onSelectTab?: (tab: 'posts' | 'reels') => void;
  onInlineEditClick?: () => void;
}

export function ProfileHeader({
  profile,
  isOwnProfile = false,
  onSelectTab,
  onInlineEditClick,
}: ProfileHeaderProps) {
  const [reportOpen, setReportOpen] = React.useState(false);
  const [storyComposerOpen, setStoryComposerOpen] = React.useState(false);
  const [storyViewerOpen, setStoryViewerOpen] = React.useState(false);
  const [crystelOpen, setCrystelOpen] = React.useState(false);
  const [bioExpanded, setBioExpanded] = React.useState(false);
  const [followListKind, setFollowListKind] = React.useState<'followers' | 'following' | null>(null);
  const myPresenceState = useChatStore((s) => s.myPresenceState);
  const peerPresenceState = useChatStore(
    (s) => s.presenceByUser[profile.userId]?.state
  );
  const effectivePresence = resolveEffectivePresenceState(
    undefined,
    isOwnProfile ? myPresenceState : (peerPresenceState ?? profile.presence ?? 'offline')
  );
  const presenceTooltip =
    effectivePresence === 'focus'
      ? 'Focus Mode'
      : getPresenceLabel(effectivePresence);
  const [displayFollowerCount, setDisplayFollowerCount] = React.useState(profile.followerCount ?? 0);

  React.useEffect(() => {
    setDisplayFollowerCount(profile.followerCount ?? 0);
  }, [profile.followerCount]);

  const handleFollowChange = React.useCallback((_isFollowing: boolean, newCount: number) => {
    setDisplayFollowerCount(newCount);
  }, []);

  const { data: profileStats } = useQuery<UserProfileStats>({
    queryKey: ['user-stats', isOwnProfile ? 'me' : profile.userId],
    queryFn: () =>
      isOwnProfile ? exploreApi.getMyStats() : exploreApi.getUserStats(profile.userId),
    enabled: Boolean(profile.userId),
    staleTime: 30_000,
  });

  const { data: followListUsers = [], isLoading: isLoadingFollowList } = useQuery<UserFollowItem[]>({
    queryKey: [followListKind || 'followers', profile.userId],
    queryFn: () =>
      followListKind === 'followers'
        ? socialApi.getFollowers(profile.userId, { limit: 50 })
        : socialApi.getFollowing(profile.userId, { limit: 50 }),
    enabled: Boolean(followListKind && profile.userId),
    staleTime: 15 * 1000,
  });

  const { data: userStoryGroup } = useUserStories(profile.userId);
  const { data: profileLocation } = useQuery<ProfileLocationData | null>({
    queryKey: ['profile-location', profile.userId],
    enabled: Boolean(profile.userId),
    retry: false,
    staleTime: 60_000,
    queryFn: () => locationApi.getProfileLocation(profile.userId),
  });

  const placeLabel = React.useMemo(
    () =>
      profileLocation
        ? [profileLocation.city, profileLocation.country].filter(Boolean).join(', ')
        : '',
    [profileLocation]
  );

  const safeLinkHref = React.useMemo(() => {
    const raw = profile.link?.trim();
    if (!raw) return null;
    try {
      const u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
    } catch {
      return null;
    }
  }, [profile.link]);

  const isLongBio = Boolean(
    profile.bio && (profile.bio.length > 120 || profile.bio.includes('\n'))
  );
  const hasActiveStories = Boolean(userStoryGroup && userStoryGroup.stories.length > 0);
  const userInitial = profile.name
    ? profile.name[0].toUpperCase()
    : profile.username
    ? profile.username[0].toUpperCase()
    : 'U';

  const memberSinceFormatted = React.useMemo(() => {
    try {
      return format(parseISO(profile.createdAt), 'MMMM yyyy');
    } catch {
      return 'Recently';
    }
  }, [profile.createdAt]);

  const planTier: 'free' | 'crystel_lite' | 'crystel' =
    profile.premiumPlan === 'crystel' || profile.premiumPlan === 'crystel_lite'
      ? profile.premiumPlan
      : 'free';
  const isCrystel = planTier === 'crystel';
  const isLite = planTier === 'crystel_lite';

  const dobFormatted = React.useMemo(() => {
    if (!profile.dateOfBirth) return null;
    try {
      return format(parseISO(profile.dateOfBirth), 'MMMM d, yyyy');
    } catch {
      return profile.dateOfBirth;
    }
  }, [profile.dateOfBirth]);

  return (
    <div
      data-plan-tier={planTier}
      className={cn(
        'relative border-b pb-6 overflow-hidden',
        isCrystel
          ? 'bg-gradient-to-b from-[#170c26] via-[#0e0a16] to-card border-violet-500/40 shadow-[0_12px_48px_-24px_rgba(168,85,247,0.55)]'
          : isLite
          ? 'bg-gradient-to-b from-[#081926] via-[#0a1118] to-card border-sky-500/35'
          : 'bg-card'
      )}
    >
      {/* Prismatic bottom hairline for Crystel / Lite */}
      {isCrystel && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-cyan-400 via-violet-500 to-pink-500" />
      )}
      {isLite && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-sky-500/80 via-cyan-300 to-blue-500/80" />
      )}

      {/* Banner */}
      <div
        className={cn(
          'group relative h-48 sm:h-64 w-full overflow-hidden',
          isCrystel
            ? 'bg-[radial-gradient(ellipse_at_top_left,_rgba(103,232,249,0.35),_transparent_45%),radial-gradient(ellipse_at_top_right,_rgba(236,72,153,0.35),_transparent_48%),linear-gradient(135deg,#1e1033_0%,#0f172a_55%,#2e1065_100%)]'
            : isLite
            ? 'bg-[radial-gradient(ellipse_at_top_right,_rgba(56,189,248,0.32),_transparent_50%),linear-gradient(135deg,#082f49_0%,#0c192c_55%,#0369a1_100%)]'
            : 'bg-gradient-to-r from-muted/80 via-muted to-muted/60'
        )}
      >
        {profile.bannerUrl && (
          <OptimizedImage
            src={normalizeStorageUrl(profile.bannerUrl)}
            alt="Profile Banner"
            fill
            sizes="(max-width: 768px) 100vw, 1024px"
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
          />
        )}
        {isOwnProfile && (
          <Link
            href="/profile/edit"
            className="absolute top-4 right-4 bg-background/80 hover:bg-background/95 backdrop-blur px-3 py-1.5 rounded-full text-xs font-medium flex items-center shadow transition-colors"
          >
            <Pencil className="h-3.5 w-3.5 mr-1.5" />
            Edit Cover
          </Link>
        )}
      </div>

      {/* Profile info section */}
      <div className="max-w-4xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between -mt-16 sm:-mt-20 mb-4 gap-4">
          <div className="relative inline-block self-start">
            <div
              role={hasActiveStories ? 'button' : undefined}
              tabIndex={hasActiveStories ? 0 : undefined}
              onClick={() => {
                if (hasActiveStories) setStoryViewerOpen(true);
              }}
              onKeyDown={(e) => {
                if (hasActiveStories && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  setStoryViewerOpen(true);
                }
              }}
              aria-label={hasActiveStories ? `View @${profile.username}'s story` : undefined}
              data-testid="profile-avatar-story-ring"
              data-ring={hasActiveStories ? (userStoryGroup?.hasUnviewed ? 'unviewed' : 'viewed') : 'none'}
              className={cn(
                'rounded-full transition-transform',
                hasActiveStories
                  ? 'cursor-pointer hover:scale-[1.02] p-1'
                  : isCrystel || isLite
                  ? 'p-[3px]'
                  : '',
                hasActiveStories && userStoryGroup?.hasUnviewed && 'bg-gradient-to-tr from-blue-600 via-sky-500 to-cyan-400',
                hasActiveStories && !userStoryGroup?.hasUnviewed && 'bg-muted-foreground/40',
                !hasActiveStories && isCrystel && 'bg-gradient-to-tr from-cyan-400 via-violet-500 to-pink-500 shadow-[0_0_24px_rgba(168,85,247,0.55)]',
                !hasActiveStories && isLite && 'bg-gradient-to-tr from-sky-500 via-cyan-300 to-blue-500 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
              )}
            >
              <Avatar className="h-28 w-28 sm:h-32 sm:w-32 border-4 border-card shadow-lg ring-2 ring-transparent hover:ring-primary/50 transition-all">
                {profile.avatarUrl && (
                  <AvatarImage src={normalizeStorageUrl(profile.avatarUrl)} alt={profile.name || profile.username} />
                )}
                <AvatarFallback className="text-3xl font-bold bg-muted">
                  {userInitial}
                </AvatarFallback>
              </Avatar>
            </div>
            {isOwnProfile && (
              <Link
                href="/profile/edit"
                className="absolute bottom-1 right-1 bg-primary text-primary-foreground p-2 rounded-full shadow hover:bg-primary/90 transition-colors"
                aria-label="Edit avatar"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          {isOwnProfile ? (
            <div className="sm:self-end flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => setStoryComposerOpen(true)}
                data-testid="add-to-story-btn"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add to story
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCrystelOpen(true)}
                data-testid="profile-crystel-btn"
                className={cn(
                  'gap-1.5 font-semibold',
                  isCrystel
                    ? 'border-violet-500/50 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                    : isLite
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                    : 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                )}
              >
                <CrystalBadge plan={planTier} size={15} showEmpty />
                {isCrystel ? 'Crystel' : isLite ? 'Lite' : 'Crystel'}
              </Button>
              <ProfileQrDialog profile={profile} />
              {onInlineEditClick ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onInlineEditClick}
                  data-testid="inline-edit-profile-btn"
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit Profile
                </Button>
              ) : (
                <Button asChild variant="outline" size="sm">
                  <Link href="/profile/edit">
                    <Pencil className="mr-2 h-4 w-4" />
                    Edit Profile
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="sm:self-end flex flex-wrap items-center gap-2">
              <FollowButton
                userId={profile.userId}
                initialIsFollowing={profile.isFollowedByViewer}
                initialFollowerCount={profile.followerCount}
                followSource="profile"
                onFollowChange={handleFollowChange}
              />
              <ProfileQrDialog profile={profile} />
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReportOpen(true)}
                className="text-muted-foreground hover:text-destructive gap-1.5"
                title="Report user"
              >
                <Flag className="h-4 w-4" />
                Report
              </Button>
            </div>
          )}
        </div>

        {/* Name and Handle */}
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <h2 className="text-2xl font-bold tracking-tight">
              {profile.name || profile.username}
            </h2>
            <VerifiedBadge
              verified={profile.verified}
              category={profile.verificationCategory}
              size="lg"
            />
            <CrystalBadge plan={planTier} size={20} />
            {(profile.driveBoostGb ?? 0) > 0 && (
              <span
                title={`+${profile.driveBoostGb} GB Zenuxs Drive`}
                className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 border border-sky-500/25 px-2 py-0.5 text-[10px] font-mono font-semibold text-sky-300"
              >
                <HardDrive className="h-3 w-3" />+{profile.driveBoostGb}G
              </span>
            )}
            <span
              title={presenceTooltip}
              aria-label={presenceTooltip}
              className="inline-flex items-center"
              data-testid="profile-presence-icon"
            >
              <PresenceStatusIcon state={effectivePresence} size={16} />
            </span>
          </div>
          <p className="text-sm font-medium text-muted-foreground">
            @{profile.username}
          </p>
        </div>

        {/* Stats: Posts, Reels, Followers, Following, Total likes */}
        <div
          className={cn(
            'flex flex-wrap items-center gap-x-6 gap-y-2 mt-3 text-sm',
            isCrystel &&
              'rounded-xl border border-violet-500/25 bg-violet-950/25 backdrop-blur-sm px-4 py-2.5',
            isLite &&
              'rounded-xl border border-sky-500/20 bg-sky-950/20 px-4 py-2.5'
          )}
          data-testid="profile-stats-row"
        >
          <button
            type="button"
            onClick={() => {
              onSelectTab?.('posts');
              document.getElementById('profile-posts')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="hover:underline focus:outline-none text-left"
          >
            <span className="font-semibold text-foreground" data-testid="profile-stat-posts">
              {profileStats?.postCount ?? profile.postCount ?? 0}
            </span>{' '}
            <span className="text-muted-foreground">Posts</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectTab?.('reels');
              document.getElementById('profile-posts')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="hover:underline focus:outline-none text-left"
          >
            <span className="font-semibold text-foreground" data-testid="profile-stat-reels">
              {profileStats?.reelCount ?? 0}
            </span>{' '}
            <span className="text-muted-foreground">Reels</span>
          </button>
          <button
            type="button"
            onClick={() => setFollowListKind('followers')}
            className="hover:underline focus:outline-none text-left"
          >
            <span className="font-semibold text-foreground" data-testid="profile-stat-followers">
              {displayFollowerCount}
            </span>{' '}
            <span className="text-muted-foreground">Followers</span>
          </button>
          <button
            type="button"
            onClick={() => setFollowListKind('following')}
            className="hover:underline focus:outline-none text-left"
          >
            <span className="font-semibold text-foreground" data-testid="profile-stat-following">
              {profileStats?.followingCount ?? profile.followingCount ?? 0}
            </span>{' '}
            <span className="text-muted-foreground">Following</span>
          </button>
          <div>
            <span className="font-semibold text-foreground" data-testid="profile-stat-likes">
              {profileStats?.totalLikesReceived ?? 0}
            </span>{' '}
            <span className="text-muted-foreground">Total likes</span>
          </div>
        </div>

        {/* Bio (truncated to 2 lines with "more" toggle) */}
        {profile.bio && (
          <div className="mt-3 max-w-2xl">
            <p
              className={cn(
                'text-sm text-foreground/90 leading-relaxed whitespace-pre-line',
                !bioExpanded && isLongBio && 'line-clamp-2'
              )}
            >
              {profile.bio}
            </p>
            {isLongBio && (
              <button
                type="button"
                onClick={() => setBioExpanded((v) => !v)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground mt-0.5"
              >
                {bioExpanded ? 'less' : 'more'}
              </button>
            )}
          </div>
        )}

        {/* Metadata Badges */}
        <div className="flex flex-wrap items-center gap-4 mt-4 text-xs text-muted-foreground">
          {placeLabel && (
            <div className="flex items-center" data-testid="profile-header-location">
              <MapPin className="mr-1.5 h-3.5 w-3.5 text-primary" />
              <span>{placeLabel}</span>
            </div>
          )}

          {safeLinkHref && (
            <a
              href={safeLinkHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="profile-header-link"
              className="flex items-center text-primary hover:underline font-medium"
            >
              <Link2 className="mr-1.5 h-3.5 w-3.5" />
              <span className="truncate max-w-[220px]">
                {safeLinkHref.replace(/^https?:\/\//, '').replace(/\/$/, '')}
              </span>
            </a>
          )}

          <div className="flex items-center">
            <Calendar className="mr-1.5 h-3.5 w-3.5" />
            <span>Joined {memberSinceFormatted}</span>
          </div>

          {dobFormatted && (
            <div className="flex items-center">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              <span>Born {dobFormatted}</span>
            </div>
          )}

          <div className="flex items-center">
            <Globe className="mr-1.5 h-3.5 w-3.5" />
            <span className="uppercase">{profile.language}</span>
          </div>
        </div>
      </div>

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="user"
        targetId={profile.userId}
        targetTitle={`@${profile.username}`}
      />

      <StoryComposer
        open={storyComposerOpen}
        onOpenChange={setStoryComposerOpen}
      />

      {storyViewerOpen && userStoryGroup && userStoryGroup.stories.length > 0 && (
        <StoryViewer
          groups={[userStoryGroup]}
          initialGroupIndex={0}
          open={storyViewerOpen}
          onClose={() => setStoryViewerOpen(false)}
        />
      )}

      <Dialog
        open={Boolean(followListKind)}
        onOpenChange={(open) => {
          if (!open) setFollowListKind(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="capitalize">
              {followListKind === 'followers' ? 'Followers' : 'Following'}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto divide-y divide-border/50">
            {isLoadingFollowList ? (
              <div className="space-y-1 py-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center justify-between py-2.5 gap-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                      <div className="space-y-1.5">
                        <Skeleton className="h-3.5 w-28" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                    <Skeleton className="h-8 w-20 rounded-md" />
                  </div>
                ))}
              </div>
            ) : followListUsers.length === 0 ? (
              <div className="py-10 flex flex-col items-center justify-center text-center space-y-2">
                <Users className="w-12 h-12 text-muted-foreground" />
                <p className="text-lg font-medium text-foreground">
                  {followListKind === 'followers' ? 'No followers yet' : 'Not following anyone'}
                </p>
                <p className="text-sm text-muted-foreground max-w-sm text-center">
                  {followListKind === 'followers'
                    ? 'Followers will appear here once people connect.'
                    : 'Accounts followed will appear here.'}
                </p>
              </div>
            ) : (
              followListUsers.map((u) => {
                const name = u.name || u.username;
                const initials = (name[0] || 'U').toUpperCase();
                return (
                  <div key={u.userId} className="flex items-center justify-between py-2.5 gap-3">
                    <Link
                      href={`/${u.username}`}
                      onClick={() => setFollowListKind(null)}
                      className="flex items-center gap-3 min-w-0 group"
                    >
                      <Avatar className="w-9 h-9 border border-border/50 shrink-0">
                        <AvatarImage
                          src={u.avatarUrl ? normalizeStorageUrl(u.avatarUrl) : undefined}
                          alt={name}
                        />
                        <AvatarFallback className="text-xs font-semibold">{initials}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground group-hover:underline truncate">
                          {name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">@{u.username}</p>
                      </div>
                    </Link>
                    <FollowButton
                      userId={u.userId}
                      initialIsFollowing={u.isFollowedByViewer ?? false}
                      size="sm"
                    />
                  </div>
                );
              })
            )}
          </div>
        </DialogContent>
      </Dialog>

      <CrystelModal open={crystelOpen} onOpenChange={setCrystelOpen} />
    </div>
  );
}

