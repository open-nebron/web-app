'use client';

import * as React from 'react';
import Link from 'next/link';
import { Grid3X3, Film, Heart, UserRound } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PostComposer } from '@/components/social/PostComposer';
import { PostList } from '@/components/social/PostList';
import { ProfilePostGrid } from './profile-post-grid';
import { ReelGrid } from '@/components/reels/reel-grid';
import { ProfileMap } from '@/components/location/profile-map';
import type { Post, UserProfile } from '@/lib/types';
import { cn } from '@/lib/utils';

export type ProfileTabKey = 'posts' | 'reels' | 'likes' | 'about';

interface ProfileTabsProps {
  profile: UserProfile;
  isOwnProfile: boolean;
  activeTab: ProfileTabKey;
  onTabChange: (tab: ProfileTabKey) => void;
  posts: Post[];
  isPostsLoading: boolean;
  hasNextPostsPage?: boolean;
  isFetchingNextPostsPage?: boolean;
  fetchNextPostsPage?: () => void;
  likedPosts?: Post[];
  isLikedPostsLoading?: boolean;
  hasNextLikedPage?: boolean;
  isFetchingNextLikedPage?: boolean;
  fetchNextLikedPage?: () => void;
}

export function ProfileTabs({
  profile,
  isOwnProfile,
  activeTab,
  onTabChange,
  posts,
  isPostsLoading,
  hasNextPostsPage,
  isFetchingNextPostsPage,
  fetchNextPostsPage,
  likedPosts = [],
  isLikedPostsLoading = false,
  hasNextLikedPage,
  isFetchingNextLikedPage,
  fetchNextLikedPage,
}: ProfileTabsProps) {
  const prefersReducedMotion = useReducedMotion();

  const tabItems: Array<{ id: ProfileTabKey; label: string }> = isOwnProfile
    ? [
        { id: 'posts', label: 'Posts' },
        { id: 'reels', label: 'Reels' },
        { id: 'likes', label: 'Likes' },
        { id: 'about', label: 'About' },
      ]
    : [
        { id: 'posts', label: 'Posts' },
        { id: 'reels', label: 'Reels' },
        { id: 'about', label: 'About' },
      ];

  return (
    <div id="profile-posts" className="max-w-5xl scroll-mt-20 mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex items-center gap-1 rounded-full border p-1"
        data-testid="profile-tabs-list"
      >
        {tabItems.map((tab) => {
          const Icon = {posts: Grid3X3, reels: Film, likes: Heart, about: UserRound}[tab.id];
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              data-testid={`profile-tab-${tab.id}`}
              className={cn(
                'relative isolate flex flex-1 items-center justify-center gap-2 py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap',
                isActive ? 'text-background font-semibold' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="hidden sm:block size-4" />
              <span>{tab.label}</span>
              {isActive && (
                <motion.span
                  layoutId={`profile-tab-underline-${profile.userId}`}
                  transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.18 }}
                  className="absolute inset-0 -z-10 bg-foreground rounded-full"
                />
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'posts' && (
        <div className="space-y-6">
          {isOwnProfile && (
            <PostComposer placeholder="Share something with your followers..." />
          )}
          <ProfilePostGrid
            posts={posts}
            isLoading={isPostsLoading}
            hasNextPage={hasNextPostsPage}
            isFetchingNextPage={isFetchingNextPostsPage}
            fetchNextPage={fetchNextPostsPage}
            impressionSource="profile"
            emptyMessage="No posts yet"
            emptyDescription={
              isOwnProfile
                ? 'Your posts will appear here. Publish your first post above!'
                : `@${profile.username} hasn't posted anything yet.`
            }
          />
        </div>
      )}

      {activeTab === 'reels' && (
        <ReelGrid userId={profile.userId} isOwnProfile={isOwnProfile} />
      )}

      {isOwnProfile && activeTab === 'likes' && (
        <PostList
          posts={likedPosts}
          isLoading={isLikedPostsLoading}
          hasNextPage={hasNextLikedPage}
          isFetchingNextPage={isFetchingNextLikedPage}
          fetchNextPage={fetchNextLikedPage}
          impressionSource="profile"
          emptyMessage="No liked posts yet"
          emptyDescription="Posts you like on Nebron will appear here."
        />
      )}

      {activeTab === 'about' && (
        <div className="space-y-6">
          <ProfileMap userId={profile.userId} />
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">About</CardTitle>
            </CardHeader>
            <CardContent>
              {profile.about ? (
                <p className="text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                  {profile.about}
                </p>
              ) : profile.bio ? (
                <p className="text-sm leading-relaxed whitespace-pre-line text-foreground/90">
                  {profile.bio}
                </p>
              ) : isOwnProfile ? (
                <div className="text-center py-8">
                  <p className="text-sm text-muted-foreground">
                    No bio or about section written yet.
                  </p>
                  <Button asChild variant="link" size="sm" className="mt-2">
                    <Link href="/profile/edit">Add details to your profile</Link>
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No bio or about section provided.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
