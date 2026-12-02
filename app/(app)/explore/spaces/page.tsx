'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Compass,
  Loader2,
  Search,
  ShieldCheck,
  Users,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { useDiscoverSpaces, useRequestJoinSpace } from '@/hooks/useSpaces';
import type { DiscoverSpaceItem } from '@/lib/spaces-api';
import { normalizeStorageUrl } from '@/lib/utils';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'community', label: 'Community' },
  { id: 'study', label: 'Study' },
  { id: 'team', label: 'Team' },
  { id: 'tech', label: 'Tech' },
  { id: 'creative', label: 'Creative' },
];

export default function DiscoverSpacesPage() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState('');
  const [category, setCategory] = useState('all');
  const [previewSpace, setPreviewSpace] = useState<DiscoverSpaceItem | null>(null);

  const { data, isLoading } = useDiscoverSpaces({
    q: searchInput.trim() || undefined,
    category: category !== 'all' ? category : undefined,
  });

  const joinMutation = useRequestJoinSpace();
  const spaces = useMemo(() => data?.data || [], [data]);

  const handleJoin = async (space: DiscoverSpaceItem) => {
    if (space.joined) {
      router.push(`/spaces/${space.id}`);
      return;
    }
    try {
      const res = await joinMutation.mutateAsync(space.id);
      setPreviewSpace(null);
      if (res.joined) {
        toast({ title: `Joined ${space.name}` });
        router.push(`/spaces/${space.id}`);
      } else {
        toast({ title: 'Join request sent', description: 'Waiting for admin approval.' });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not join space',
        description: err instanceof Error ? err.message : 'Request failed',
      });
    }
  };

  return (
    <div>
      <AppHeader
        title="Discover Spaces"
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/spaces">My Spaces</Link>
          </Button>
        }
      />

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search public spaces..."
              className="pl-9"
              data-testid="discover-spaces-search"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((cat) => (
              <Button
                key={cat.id}
                type="button"
                size="sm"
                variant={category === cat.id ? 'default' : 'outline'}
                className="h-8 text-xs"
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </Button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-44 rounded-xl" />
            ))}
          </div>
        ) : spaces.length === 0 ? (
          <Card className="border-dashed text-center py-12">
            <CardHeader>
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2">
                <Compass className="w-6 h-6" />
              </div>
              <CardTitle>No public spaces found</CardTitle>
              <CardDescription>
                Try another search or create a public space from a template.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/spaces/create">Create Space</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {spaces.map((space) => {
              const initials = space.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0] || '')
                .join('')
                .toUpperCase();

              return (
                <Card
                  key={space.id}
                  data-testid={`discover-space-card-${space.id}`}
                  className="cursor-pointer hover:border-primary/50 transition-colors flex flex-col justify-between overflow-hidden"
                  onClick={() => setPreviewSpace(space)}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-muted border flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden">
                          {space.iconUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={normalizeStorageUrl(space.iconUrl)}
                              alt={space.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            initials || 'SP'
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <CardTitle className="text-base truncate">{space.name}</CardTitle>
                            {space.verified && (
                              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                            )}
                          </div>
                          {space.category && (
                            <Badge variant="secondary" className="text-[10px] mt-1 capitalize">
                              {space.category}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-0">
                    <p className="text-xs text-muted-foreground line-clamp-2 min-h-[2rem]">
                      {space.description || 'Community space on Nebron'}
                    </p>
                    <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          {space.onlineCount} online
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {space.memberCount}
                        </span>
                      </div>
                      <span className="text-primary font-medium inline-flex items-center gap-1">
                        {space.joined ? 'Joined' : 'Preview'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={Boolean(previewSpace)} onOpenChange={(o) => !o && setPreviewSpace(null)}>
        <DialogContent>
          {previewSpace && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-muted border flex items-center justify-center font-bold overflow-hidden shrink-0">
                    {previewSpace.iconUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={normalizeStorageUrl(previewSpace.iconUrl)}
                        alt={previewSpace.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Layers className="w-5 h-5 text-muted-foreground" />
                    )}
                  </div>
                  <div>
                    <DialogTitle className="flex items-center gap-1.5">
                      {previewSpace.name}
                      {previewSpace.verified && (
                        <ShieldCheck className="w-4 h-4 text-primary" />
                      )}
                    </DialogTitle>
                    <DialogDescription>
                      {previewSpace.memberCount} members &middot; {previewSpace.onlineCount} online
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <p className="text-sm text-muted-foreground">
                {previewSpace.description || 'Public community space on Nebron.'}
              </p>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setPreviewSpace(null)}>
                  Close
                </Button>
                <Button
                  type="button"
                  disabled={joinMutation.isPending}
                  onClick={() => handleJoin(previewSpace)}
                  data-testid="discover-preview-join-btn"
                >
                  {joinMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {previewSpace.joined ? 'Open Space' : 'Join Space'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
