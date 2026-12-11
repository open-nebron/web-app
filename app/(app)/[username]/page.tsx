'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  UserX,
  ArrowLeft,
  MessageSquare,
  ShieldAlert,
  UserCheck,
  VolumeX,
  Volume2,
  Flag,
  Loader2,
  Lock,
  Clock,
  MoreHorizontal,
  Share2,
} from 'lucide-react';
import { usePublicProfile, useProfile } from '@/hooks/use-profile';
import { useUserPosts, useMyLikedPosts } from '@/hooks/usePosts';
import { useAuthStore } from '@/lib/auth-store';
import { AppHeader } from '@/components/layout/app-header';
import { ProfileHeader } from '@/components/profile/profile-header';
import { ProfileTabs, type ProfileTabKey } from '@/components/profile/profile-tabs';
import { FollowButton } from '@/components/social/FollowButton';
import { ProfileQrDialog } from '@/components/social/profile-qr-dialog';
import { PrivateAccountLock } from '@/components/social/private-account-lock';
import { VerifiedBadge } from '@/components/social/verified-badge';
import {
  PresenceStatusIcon,
  getPresenceLabel,
  resolveEffectivePresenceState,
} from '@/components/chat/presence-dot';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ApiError } from '@/lib/api';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { chatApi } from '@/lib/chat-api';
import { useProfileVisitBeacon } from '@/lib/beacons';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export default function PublicProfilePage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const username = typeof params?.username === 'string' ? params.username : '';

  const currentUser = useAuthStore((s) => s.user);
  const { data: myProfile } = useProfile();
  const { data: profile, isLoading, isError } = usePublicProfile(username);

  useProfileVisitBeacon(profile?.userId, currentUser?.userId);
  const {
    posts,
    isLoading: isPostsLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useUserPosts(profile?.userId);

  const isSelf = Boolean(
    currentUser?.userId && profile?.userId && currentUser.userId === profile.userId
  );

  const {
    posts: likedPosts,
    isLoading: isLikedPostsLoading,
    hasNextPage: hasNextLikedPage,
    isFetchingNextPage: isFetchingNextLikedPage,
    fetchNextPage: fetchNextLikedPage,
  } = useMyLikedPosts(isSelf);

  const [isStartingChat, setIsStartingChat] = React.useState(false);
  const [showBlockDialog, setShowBlockDialog] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<ProfileTabKey>('posts');

  React.useEffect(() => {
    if (typeof window === 'undefined' || !profile?.userId) return;
    const saved = sessionStorage.getItem(`nebron:profile_tab_${profile.userId}`) as ProfileTabKey | null;
    if (saved && ['posts', 'reels', 'about'].includes(saved)) {
      setActiveTab(saved);
    }
  }, [profile?.userId]);

  const handleTabChange = (tab: ProfileTabKey) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined' && profile?.userId) {
      sessionStorage.setItem(`nebron:profile_tab_${profile.userId}`, tab);
    }
  };

  const handleShareProfile = async () => {
    if (!profile || typeof window === 'undefined') return;
    const url = `${window.location.origin}/${profile.username}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: `@${profile.username} on Nebron`, url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast({ title: 'Link copied' });
      }
    } catch {
      // Cancelled
    }
  };

  // Self profile redirect
  React.useEffect(() => {
    if (
      (myProfile?.username && username && myProfile.username.toLowerCase() === username.toLowerCase()) ||
      (currentUser?.userId && profile?.userId && currentUser.userId === profile.userId)
    ) {
      router.replace('/profile');
    }
  }, [myProfile, currentUser, username, profile, router]);

  // Relationship query
  const { data: relationship } = useQuery({
    queryKey: ['relationship', profile?.userId],
    queryFn: () => chatApi.getRelationship(profile!.userId),
    enabled: Boolean(profile?.userId && currentUser?.userId !== profile?.userId),
    staleTime: 60 * 1000,
  });

  const isBlocked = relationship?.blocked ?? false;
  const muteState = relationship?.mute || relationship?.muted;
  const isMuted = Boolean(muteState?.messages || muteState?.calls);

  const toggleBlockMutation = useMutation({
    mutationFn: async () => {
      if (!profile) return;
      if (isBlocked) {
        await chatApi.unblockUser(profile.userId);
      } else {
        await chatApi.blockUser(profile.userId);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['relationship', profile?.userId] });
      setShowBlockDialog(false);
      toast({
        title: isBlocked ? 'User unblocked' : 'User blocked',
        description: isBlocked
          ? `@${profile?.username} has been unblocked.`
          : `@${profile?.username} has been blocked.`,
      });
    },
    onError: (err: any) => {
      toast({
        variant: 'destructive',
        title: 'Action failed',
        description: err.message || 'Could not update block status',
      });
    },
  });

  const toggleMuteMutation = useMutation({
    mutationFn: async () => {
      if (!profile) return;
      if (isMuted) {
        await chatApi.unmuteUser(profile.userId);
      } else {
        await chatApi.muteUser(profile.userId, { calls: true, messages: true });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['relationship', profile?.userId] });
      toast({
        title: isMuted ? 'User unmuted' : 'User muted',
        description: isMuted
          ? `Notifications from @${profile?.username} are now unmuted.`
          : `Notifications from @${profile?.username} are now muted.`,
      });
    },
    onError: (err: any) => {
      toast({
        variant: 'destructive',
        title: 'Action failed',
        description: err.message || 'Could not update mute status',
      });
    },
  });

  const [dmNotAllowed, setDmNotAllowed] = React.useState(false);

  const handleStartChat = async () => {
    if (!profile) return;
    try {
      setIsStartingChat(true);
      setDmNotAllowed(false);
      const res = await chatApi.createDirect(profile.userId);
      if (!res.conversationId) {
        throw new Error('Could not resolve conversation ID');
      }
      router.push(`/chat/${res.conversationId}`);
    } catch (err: any) {
      if (
        err instanceof ApiError &&
        err.status === 403 &&
        (err.data as { error?: { code?: string } } | undefined)?.error?.code === 'dm_not_allowed'
      ) {
        setDmNotAllowed(true);
        return;
      }
      toast({
        variant: 'destructive',
        title: 'Could not open chat',
        description: err.message || 'Failed to start conversation',
      });
    } finally {
      setIsStartingChat(false);
    }
  };

  const handleReport = () => {
    toast({
      title: 'Report submitted',
      description: `Thank you. Our safety team will review @${profile?.username || username}.`,
    });
  };

  if (isLoading) {
    return (
      <div>
        <AppHeader title={`@${username}`} />
        <div className="space-y-6">
          <Skeleton className="h-64 w-full" />
          <div className="max-w-4xl mx-auto px-4 md:px-6 space-y-4">
            <Skeleton className="h-28 w-28 rounded-full -mt-16" />
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-32" />
            <div className="space-y-3 pt-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-4 border rounded-xl bg-card space-y-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-12 w-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div>
        <AppHeader title="Profile Not Found" />
        <div className="max-w-md mx-auto py-24 px-6 text-center">
          <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center mx-auto mb-4 text-muted-foreground">
            <UserX className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">Profile not found</h2>
          <p className="text-sm text-muted-foreground mt-2 mb-6">
            The user @{username} doesn&apos;t exist on nebron.
          </p>
          <Button asChild variant="outline">
            <Link href="/profile">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Return to your profile
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const isLockedPrivate = Boolean(
    profile.isPrivate && !isSelf && !profile.isFollowedByViewer
  );

  if (isLockedPrivate) {
    const display = profile.name || profile.username;
    return (
      <div>
        <AppHeader title={`@${profile.username}`} />
        <div className="h-44 w-full bg-gradient-to-r from-primary/15 via-muted to-primary/10 border-b" />
        <div className="max-w-4xl mx-auto px-6 pb-10">
          <div className="-mt-14 mb-4 flex items-end justify-between gap-4">
            <Avatar className="h-28 w-28 border-4 border-background shadow-md">
              <AvatarImage src={profile.avatarUrl || undefined} alt={profile.username} />
              <AvatarFallback className="text-2xl font-bold">
                {display.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex items-center gap-2 pb-1">
              <FollowButton
                userId={profile.userId}
                initialIsFollowing={false}
                initialFollowerCount={profile.followerCount}
                followSource="profile"
                size="sm"
              />
              <Button
                onClick={handleStartChat}
                disabled={isStartingChat || isBlocked}
                size="sm"
                variant="outline"
                className="gap-2"
              >
                <MessageSquare className="h-4 w-4" />
                {isStartingChat ? 'Opening...' : 'Send Message'}
              </Button>
              <ProfileQrDialog profile={profile} />
            </div>
          </div>

          <div className="space-y-1.5 mb-5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight">{display}</h1>
              <VerifiedBadge verified={profile.verified} category={profile.verificationCategory} />
              {(() => {
                const effective = resolveEffectivePresenceState(
                  undefined,
                  profile.presence ?? 'offline'
                );
                const label = effective === 'focus' ? 'Focus Mode' : getPresenceLabel(effective);
                return (
                  <span title={label} aria-label={label} className="inline-flex items-center">
                    <PresenceStatusIcon state={effective} size={15} />
                  </span>
                );
              })()}
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                <Lock className="w-3 h-3" /> Private
              </span>
              {profile.hasPendingRequest && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                  <Clock className="w-3 h-3" /> Request pending
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">@{profile.username}</p>
            <div className="flex items-center gap-4 text-sm pt-1">
              <span>
                <strong className="font-semibold">{profile.followerCount ?? 0}</strong>{' '}
                <span className="text-muted-foreground">followers</span>
              </span>
              <span>
                <strong className="font-semibold">{profile.followingCount ?? 0}</strong>{' '}
                <span className="text-muted-foreground">following</span>
              </span>
            </div>
          </div>

          {dmNotAllowed && (
            <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-foreground">
              You need to be followed by {display} to message them.
            </div>
          )}

          <PrivateAccountLock />
        </div>
      </div>
    );
  }

  return (
    <div>
      <AppHeader title={`@${profile.username}`} />
      <ProfileHeader
        profile={profile}
        isOwnProfile={isSelf}
        onSelectTab={(t) => handleTabChange(t)}
      />

      <div className="max-w-4xl mx-auto px-4 md:px-6 pt-5 space-y-4">
        {isSelf && profile.isPrivate && (
          <div className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-muted text-muted-foreground font-medium">
            <Lock className="w-3.5 h-3.5" />
            <span>Private account</span>
          </div>
        )}
        {dmNotAllowed && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-foreground">
            You need to be followed by {profile.name || profile.username} to message them.
          </div>
        )}
        {/* Actions bar for other users: Message + More (Block / Mute / Report / Share) */}
        {!isSelf && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={handleStartChat}
              disabled={isStartingChat || isBlocked}
              size="sm"
              className="gap-2"
            >
              <MessageSquare className="h-4 w-4" />
              {isStartingChat ? 'Opening...' : 'Message'}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="More profile options"
                  data-testid="profile-more-menu-btn"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuItem onClick={() => void handleShareProfile()}>
                  <Share2 className="h-4 w-4 mr-2" />
                  Share profile
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => toggleMuteMutation.mutate()}
                  disabled={toggleMuteMutation.isPending}
                >
                  {isMuted ? (
                    <>
                      <Volume2 className="h-4 w-4 mr-2" />
                      Unmute notifications
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-4 w-4 mr-2" />
                      Mute notifications
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() =>
                    isBlocked ? toggleBlockMutation.mutate() : setShowBlockDialog(true)
                  }
                  disabled={toggleBlockMutation.isPending}
                  className={isBlocked ? undefined : 'text-destructive focus:text-destructive'}
                >
                  {isBlocked ? (
                    <>
                      <UserCheck className="h-4 w-4 mr-2" />
                      Unblock user
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-4 w-4 mr-2" />
                      Block user
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={handleReport}
                  className="text-destructive focus:text-destructive"
                >
                  <Flag className="h-4 w-4 mr-2" />
                  Report
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      <ProfileTabs
        profile={profile}
        isOwnProfile={isSelf}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        posts={posts}
        isPostsLoading={isPostsLoading}
        hasNextPostsPage={hasNextPage}
        isFetchingNextPostsPage={isFetchingNextPage}
        fetchNextPostsPage={fetchNextPage}
        likedPosts={likedPosts}
        isLikedPostsLoading={isLikedPostsLoading}
        hasNextLikedPage={hasNextLikedPage}
        isFetchingNextLikedPage={isFetchingNextLikedPage}
        fetchNextLikedPage={fetchNextLikedPage}
      />

      {/* Confirmation Dialog for Blocking */}
      <Dialog open={showBlockDialog} onOpenChange={setShowBlockDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Block @{profile.username}?</DialogTitle>
            <DialogDescription>
              They will no longer be able to message you or call you on nebron. You can unblock them at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setShowBlockDialog(false)}
              disabled={toggleBlockMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => toggleBlockMutation.mutate()}
              disabled={toggleBlockMutation.isPending}
              className="gap-2"
            >
              {toggleBlockMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Block User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
