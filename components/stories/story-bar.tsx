'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { StoryTile } from './story-tile';
import { StoryComposer } from './story-composer';
import { StoryViewer } from './story-viewer';
import { useStories } from '@/hooks/useStories';
import { useProfile } from '@/hooks/use-profile';
import { liveApi } from '@/lib/live-api';
import { Skeleton } from '@/components/ui/skeleton';

export function StoryBar() {
  const router = useRouter();
  const { data: profile } = useProfile();
  const { groups, isLoading } = useStories();
  const { data: liveStreams = [] } = useQuery({
    queryKey: ['live-streams', 'story-bar'],
    queryFn: () => liveApi.listStreams({ status: 'live', limit: 20 }),
    staleTime: 15_000,
    refetchInterval: 20_000,
  });

  const liveByHostId = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const s of liveStreams) {
      if (s.hostId && !m.has(s.hostId)) m.set(s.hostId, s.id);
    }
    return m;
  }, [liveStreams]);

  const [composerOpen, setComposerOpen] = React.useState(false);
  const [viewerOpen, setViewerOpen] = React.useState(false);
  const [viewerGroupIndex, setViewerGroupIndex] = React.useState(0);

  const myGroupIndex = groups.findIndex((g) => g.isMine);
  const myGroup = myGroupIndex !== -1 ? groups[myGroupIndex] : null;
  const otherGroups = groups.filter((g) => !g.isMine);

  const handleOpenGroup = (groupUserId: string) => {
    const idx = groups.findIndex((g) => g.userId === groupUserId);
    if (idx !== -1) {
      setViewerGroupIndex(idx);
      setViewerOpen(true);
    }
  };

  return (
    <>
      <div
        className="w-full p-3 border rounded-xl bg-card shadow-2xs"
        data-testid="story-bar"
      >
        <div className="flex items-center gap-4 overflow-x-auto pb-1">
          {/* Own story tile always pinned left */}
          <StoryTile
            username={profile?.username || 'you'}
            name={profile?.name}
            avatarUrl={profile?.avatarUrl}
            isMine={true}
            hasStories={Boolean(myGroup && myGroup.stories.length > 0)}
            hasUnviewed={myGroup?.hasUnviewed ?? false}
            isLive={Boolean(profile?.userId && liveByHostId.has(profile.userId))}
            onClick={() => {
              const liveId = profile?.userId ? liveByHostId.get(profile.userId) : undefined;
              if (liveId) {
                router.push(`/live/${liveId}`);
              } else if (myGroup && myGroup.stories.length > 0) {
                handleOpenGroup(myGroup.userId);
              } else {
                setComposerOpen(true);
              }
            }}
            onAddClick={() => setComposerOpen(true)}
          />

          {isLoading ? (
            <>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex flex-col items-center gap-1.5 shrink-0">
                  <Skeleton className="w-16 h-16 rounded-full" />
                  <Skeleton className="w-12 h-3" />
                </div>
              ))}
            </>
          ) : otherGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground px-2">
              Share a story or follow people to see their updates here.
            </p>
          ) : (
            otherGroups.map((group) => {
              const liveId = liveByHostId.get(group.userId);
              return (
                <StoryTile
                  key={group.userId}
                  username={group.username}
                  name={group.name}
                  avatarUrl={group.avatarUrl}
                  isMine={false}
                  hasStories={group.stories.length > 0}
                  hasUnviewed={group.hasUnviewed}
                  isLive={Boolean(liveId)}
                  onClick={() => {
                    if (liveId) {
                      router.push(`/live/${liveId}`);
                    } else {
                      handleOpenGroup(group.userId);
                    }
                  }}
                />
              );
            })
          )}
        </div>
      </div>

      <StoryComposer open={composerOpen} onOpenChange={setComposerOpen} />

      {viewerOpen && groups.length > 0 && (
        <StoryViewer
          groups={groups}
          initialGroupIndex={viewerGroupIndex}
          open={viewerOpen}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </>
  );
}
