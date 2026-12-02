'use client';

import * as React from 'react';
import Link from 'next/link';
import { Pencil, Settings } from 'lucide-react';
import { useProfile } from '@/hooks/use-profile';
import { useUserPosts, useMyLikedPosts } from '@/hooks/usePosts';
import { AppHeader } from '@/components/layout/app-header';
import { ProfileHeader } from '@/components/profile/profile-header';
import { ProfileTabs, type ProfileTabKey } from '@/components/profile/profile-tabs';
import { InlineProfileEdit } from '@/components/profile/inline-profile-edit';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const PROFILE_TAB_KEY = 'nebron:profile_tab_me';

export default function ProfilePage() {
  const { data: profile, isLoading } = useProfile();
  const [activeTab, setActiveTab] = React.useState<ProfileTabKey>('posts');
  const [inlineEditing, setInlineEditing] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = sessionStorage.getItem(PROFILE_TAB_KEY) as ProfileTabKey | null;
    if (saved && ['posts', 'reels', 'likes', 'about'].includes(saved)) {
      setActiveTab(saved);
    }
  }, []);

  const handleTabChange = (tab: ProfileTabKey) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(PROFILE_TAB_KEY, tab);
    }
  };
  const {
    posts,
    isLoading: isPostsLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useUserPosts(profile?.userId);

  const {
    posts: likedPosts,
    isLoading: isLikedPostsLoading,
    hasNextPage: hasNextLikedPage,
    isFetchingNextPage: isFetchingNextLikedPage,
    fetchNextPage: fetchNextLikedPage,
  } = useMyLikedPosts();

  if (isLoading || !profile) {
    return (
      <div>
        <AppHeader title="Profile" />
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

  return (
    <div>
      <AppHeader
        title="Profile"
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setInlineEditing((v) => !v)}
            >
              <Pencil className="mr-2 h-4 w-4" />
              {inlineEditing ? 'Close Editor' : 'Edit Profile'}
            </Button>
            <Button asChild variant="ghost" size="icon" aria-label="Full profile settings">
              <Link href="/profile/edit">
                <Settings className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        }
      />

      <ProfileHeader
        profile={profile}
        isOwnProfile={true}
        onSelectTab={(t) => handleTabChange(t)}
        onInlineEditClick={() => setInlineEditing((v) => !v)}
      />

      {inlineEditing && (
        <InlineProfileEdit
          profile={profile}
          onClose={() => setInlineEditing(false)}
        />
      )}

      <ProfileTabs
        profile={profile}
        isOwnProfile={true}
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
    </div>
  );
}
