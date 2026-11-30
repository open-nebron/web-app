'use client';

import * as React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Hash, Loader2 } from 'lucide-react';
import { SettingsSection } from '@/components/settings/settings-section';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { hashtagsApi } from '@/lib/hashtags-api';

export default function FollowedHashtagsSettingsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['followed-hashtags'],
    queryFn: () => hashtagsApi.listFollowed({ limit: 100 }),
  });

  const unfollowMutation = useMutation({
    mutationFn: (tag: string) => hashtagsApi.unfollow(tag),
    onSuccess: (_res, tag) => {
      toast({ title: `Unfollowed #${tag}` });
      queryClient.invalidateQueries({ queryKey: ['followed-hashtags'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (err: any) => {
      toast({
        title: 'Unfollow failed',
        description: err?.message || 'Unable to unfollow hashtag.',
        variant: 'destructive',
      });
    },
  });

  const items = data?.data ?? [];

  return (
    <SettingsSection
      title="Followed Hashtags"
      description="Manage hashtags included in your Following tags feed."
    >
      {isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading followed hashtags...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
          You are not following any hashtags yet.
        </div>
      ) : (
        <div className="divide-y rounded-lg border bg-card">
          {items.map((item) => (
            <div
              key={item.tag}
              className="flex items-center justify-between gap-4 p-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Hash className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/hashtag/${encodeURIComponent(item.tag)}`}
                      className="font-semibold text-sm hover:underline truncate"
                    >
                      #{item.tag}
                    </Link>
                    {item.banned && (
                      <Badge variant="destructive" className="text-[10px] gap-1">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Restricted
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.followerCount} {item.followerCount === 1 ? 'follower' : 'followers'}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={unfollowMutation.isPending}
                onClick={() => unfollowMutation.mutate(item.tag)}
              >
                Unfollow
              </Button>
            </div>
          ))}
        </div>
      )}
    </SettingsSection>
  );
}
