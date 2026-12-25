'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AppHeader } from '@/components/layout/app-header';
import { CreateSpaceDialog } from '@/components/spaces/create-space-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useQueryClient } from '@tanstack/react-query';
import { spacesQueryKeys, useMySpaces } from '@/hooks/useSpaces';
import { spacesApi } from '@/lib/spaces-api';
import { normalizeStorageUrl } from '@/lib/utils';
import { ArrowRight, Compass, Layers, Plus } from 'lucide-react';

export default function SpacesIndexPage() {
  const queryClient = useQueryClient();
  const { data: spaces = [], isLoading } = useMySpaces();
  const [dialogOpen, setDialogOpen] = useState(false);

  const handlePrefetchSpace = (spaceId: string) => {
    void queryClient.prefetchQuery({
      queryKey: spacesQueryKeys.detail(spaceId),
      queryFn: () => spacesApi.getSpaceDetail(spaceId),
      staleTime: 2 * 60 * 1000,
    });
    void queryClient.prefetchQuery({
      queryKey: spacesQueryKeys.members(spaceId),
      queryFn: () => spacesApi.listMembers(spaceId, { limit: 100 }),
      staleTime: 2 * 60 * 1000,
    });
  };

  return (
    <div>
      <AppHeader
        title="Spaces"
        actions={
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline" className="gap-1.5">
              <Link href="/explore/spaces" data-testid="spaces-discover-link">
                <Compass className="w-4 h-4" />
                Discover
              </Link>
            </Button>
            <Button
              size="sm"
              onClick={() => setDialogOpen(true)}
              data-testid="spaces-page-create-btn"
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Create or Join Space
            </Button>
          </div>
        }
      />

      <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 space-y-6">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-32 rounded-xl" />
            ))}
          </div>
        ) : spaces.length === 0 ? (
          <Card className="border-dashed text-center min-h-[400px] flex flex-col items-center justify-center">
            <CardHeader>
              <Layers className="w-12 h-12 text-muted-foreground mx-auto mb-2" />
              <CardTitle className="text-lg font-medium">No spaces yet</CardTitle>
              <CardDescription className="text-sm text-muted-foreground max-w-sm mx-auto">
                Create a community space with text &amp; voice channels, or join an existing one with an invite code.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => setDialogOpen(true)} className="gap-1.5">
                <Plus className="w-4 h-4" />
                Create or Join Space
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {spaces.map((space) => {
              const initials = space.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0] || '')
                .join('')
                .toUpperCase();

              return (
                <Link
                  key={space.id}
                  href={`/spaces/${space.id}`}
                  onMouseEnter={() => handlePrefetchSpace(space.id)}
                  data-testid={`spaces-directory-card-${space.id}`}
                  className="group block rounded-xl border bg-card p-4 hover:border-primary/50 transition-colors shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-muted border flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden">
                        {space.iconKey ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={normalizeStorageUrl(space.iconKey)}
                            alt={space.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{initials || 'S'}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-semibold text-base text-foreground truncate group-hover:underline">
                          {space.name}
                        </h2>
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                          {space.description || 'Open space channels'}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0 mt-1 transition-colors" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <CreateSpaceDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}
