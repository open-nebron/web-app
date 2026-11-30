'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Hash, Loader2, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { hashtagsApi } from '@/lib/hashtags-api';

export default function AdminHashtagsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState<'banned' | 'queue'>('banned');
  const [queueStatus, setQueueStatus] = React.useState<'pending' | 'approved' | 'removed'>('pending');
  const [banOpen, setBanOpen] = React.useState(false);
  const [banTag, setBanTag] = React.useState('');
  const [banReason, setBanReason] = React.useState('');

  const { data: bannedData, isLoading: bannedLoading } = useQuery({
    queryKey: ['admin-banned-hashtags'],
    queryFn: () => hashtagsApi.adminListBanned({ limit: 50 }),
  });

  const { data: queueData, isLoading: queueLoading } = useQuery({
    queryKey: ['admin-moderation-queue', queueStatus],
    queryFn: () => hashtagsApi.adminListModerationQueue({ status: queueStatus, limit: 50 }),
  });

  const banMutation = useMutation({
    mutationFn: () => hashtagsApi.adminBan(banTag, banReason.trim()),
    onSuccess: () => {
      toast({ title: `Banned #${banTag.replace(/^#/, '').trim().toLowerCase()}` });
      setBanOpen(false);
      setBanTag('');
      setBanReason('');
      queryClient.invalidateQueries({ queryKey: ['admin-banned-hashtags'] });
      queryClient.invalidateQueries({ queryKey: ['admin-moderation-queue'] });
    },
    onError: (err: any) => {
      toast({
        title: 'Ban failed',
        description: err?.message || 'Unable to ban hashtag.',
        variant: 'destructive',
      });
    },
  });

  const unbanMutation = useMutation({
    mutationFn: (tag: string) => hashtagsApi.adminUnban(tag),
    onSuccess: (_res, tag) => {
      toast({ title: `Unbanned #${tag}` });
      queryClient.invalidateQueries({ queryKey: ['admin-banned-hashtags'] });
    },
    onError: (err: any) => {
      toast({
        title: 'Unban failed',
        description: err?.message || 'Unable to unban hashtag.',
        variant: 'destructive',
      });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => hashtagsApi.adminApproveQueueItem(id),
    onSuccess: () => {
      toast({ title: 'Queue item approved' });
      queryClient.invalidateQueries({ queryKey: ['admin-moderation-queue'] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => hashtagsApi.adminRemoveQueueItem(id),
    onSuccess: () => {
      toast({ title: 'Content removed' });
      queryClient.invalidateQueries({ queryKey: ['admin-moderation-queue'] });
    },
  });

  const bannedList = bannedData?.data ?? [];
  const queueList = queueData?.data ?? [];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Hash className="h-6 w-6 text-primary" />
            Hashtag Moderation
          </h1>
          <p className="text-sm text-muted-foreground">
            Ban abusive hashtags and review queued posts, comments, or reels.
          </p>
        </div>

        <Button type="button" onClick={() => setBanOpen(true)}>
          <Plus className="h-4 w-4 mr-1.5" />
          Ban hashtag
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'banned' | 'queue')}>
        <TabsList>
          <TabsTrigger value="banned">Banned ({bannedList.length})</TabsTrigger>
          <TabsTrigger value="queue">Moderation queue</TabsTrigger>
        </TabsList>

        <TabsContent value="banned" className="mt-4">
          {bannedLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading banned hashtags...
            </div>
          ) : bannedList.length === 0 ? (
            <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
              No banned hashtags.
            </div>
          ) : (
            <div className="rounded-lg border bg-card divide-y">
              {bannedList.map((item) => (
                <div key={item.tag} className="p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">#{item.tag}</span>
                      <Badge variant="outline">{item.affectedContentCount} affected</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{item.reason}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Banned on {format(new Date(item.bannedAt), 'PP')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={unbanMutation.isPending}
                    onClick={() => unbanMutation.mutate(item.tag)}
                  >
                    Unban
                  </Button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="queue" className="mt-4 space-y-4">
          <div className="flex items-center gap-2">
            {(['pending', 'approved', 'removed'] as const).map((s) => (
              <Button
                key={s}
                type="button"
                size="sm"
                variant={queueStatus === s ? 'default' : 'outline'}
                onClick={() => setQueueStatus(s)}
                className="capitalize"
              >
                {s}
              </Button>
            ))}
          </div>

          {queueLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading moderation queue...
            </div>
          ) : queueList.length === 0 ? (
            <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
              No {queueStatus} moderation entries.
            </div>
          ) : (
            <div className="rounded-lg border bg-card divide-y">
              {queueList.map((entry) => (
                <div key={entry.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="secondary" className="capitalize">{entry.type}</Badge>
                      <Badge variant="destructive">#{entry.metadata.tag}</Badge>
                      <span className="text-xs text-muted-foreground">
                        by @{entry.author?.username || entry.authorId}
                      </span>
                    </div>
                    <p className="text-sm line-clamp-2">{entry.metadata.contentPreview}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Queued {format(new Date(entry.createdAt), 'PPp')}
                    </p>
                  </div>

                  {entry.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={approveMutation.isPending}
                        onClick={() => approveMutation.mutate(entry.id)}
                      >
                        <Check className="h-3.5 w-3.5 mr-1" />
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={removeMutation.isPending}
                        onClick={() => removeMutation.mutate(entry.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Remove
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={banOpen} onOpenChange={setBanOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              Ban Hashtag
            </DialogTitle>
            <DialogDescription>
              Hide this hashtag from trending, search, and tag feeds, and queue existing content for review.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ban-tag-input">Hashtag</Label>
              <Input
                id="ban-tag-input"
                placeholder="e.g. spam"
                value={banTag}
                onChange={(e) => setBanTag(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ban-reason-input">Reason (10–500 chars)</Label>
              <Textarea
                id="ban-reason-input"
                rows={3}
                placeholder="Reason for banning this hashtag..."
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setBanOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!banTag.trim() || banReason.trim().length < 10 || banMutation.isPending}
              onClick={() => banMutation.mutate()}
            >
              Ban hashtag
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
