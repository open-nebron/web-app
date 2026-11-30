'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Check, ExternalLink, Loader2, X } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { useToast } from '@/components/ui/use-toast';
import {
  verificationApi,
  type VerificationCategory,
  type VerificationRequestListItem,
} from '@/lib/verification-api';

type StatusTab = 'pending' | 'approved' | 'rejected' | 'all';

export default function AdminVerificationPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [statusTab, setStatusTab] = React.useState<StatusTab>('pending');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [rejectModalOpen, setRejectModalOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-verification-requests', statusTab, categoryFilter],
    queryFn: () =>
      verificationApi.adminListRequests({
        status: statusTab,
        category: categoryFilter === 'all' ? undefined : (categoryFilter as VerificationCategory),
        limit: 30,
      }),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['admin-verification-detail', selectedId],
    queryFn: () => verificationApi.adminGetRequestDetail(selectedId!),
    enabled: Boolean(selectedId),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => verificationApi.adminApproveRequest(id),
    onSuccess: () => {
      toast({ title: 'Verification approved' });
      queryClient.invalidateQueries({ queryKey: ['admin-verification-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-verification-detail', selectedId] });
      setSelectedId(null);
    },
    onError: (err: any) => {
      toast({
        title: 'Approve failed',
        description: err?.message || 'Unable to approve request.',
        variant: 'destructive',
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      verificationApi.adminRejectRequest(id, reason),
    onSuccess: () => {
      toast({ title: 'Verification rejected' });
      setRejectModalOpen(false);
      setRejectReason('');
      queryClient.invalidateQueries({ queryKey: ['admin-verification-requests'] });
      setSelectedId(null);
    },
    onError: (err: any) => {
      toast({
        title: 'Reject failed',
        description: err?.message || 'Unable to reject request.',
        variant: 'destructive',
      });
    },
  });

  const items: VerificationRequestListItem[] = data?.data ?? [];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BadgeCheck className="h-6 w-6 text-sky-500" />
            Verification Requests
          </h1>
          <p className="text-sm text-muted-foreground">
            Review, approve, or reject account verification applications.
          </p>
        </div>

        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            <SelectItem value="creator">Creator</SelectItem>
            <SelectItem value="brand">Brand</SelectItem>
            <SelectItem value="public_figure">Public Figure</SelectItem>
            <SelectItem value="journalist">Journalist</SelectItem>
            <SelectItem value="government">Government</SelectItem>
            <SelectItem value="other">Other</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs value={statusTab} onValueChange={(v) => setStatusTab(v as StatusTab)}>
        <TabsList>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading requests...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
          No verification requests found for this filter.
        </div>
      ) : (
        <div className="rounded-lg border overflow-x-auto bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedId(row.id)}
                  className="hover:bg-muted/30 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={row.user?.avatarUrl ?? undefined} />
                        <AvatarFallback>
                          {(row.user?.name || row.user?.username || 'U')[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium flex items-center gap-1">
                          {row.user?.name || row.user?.username || row.userId}
                          <VerifiedBadge verified={row.user?.verified} size="sm" />
                        </div>
                        {row.user?.username && (
                          <div className="text-xs text-muted-foreground">@{row.user.username}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize">{row.category.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3">
                    <Badge variant={row.status === 'approved' ? 'default' : row.status === 'rejected' ? 'destructive' : 'secondary'}>
                      {row.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {format(new Date(row.createdAt), 'PP')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(row.id);
                      }}
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Dialog/Drawer */}
      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Verification Application</DialogTitle>
            <DialogDescription>
              Inspect requester profile, supporting evidence, and recent activity.
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !detail ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading application details...
            </div>
          ) : (
            <div className="space-y-5">
              {detail.user && (
                <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-12 w-12">
                      <AvatarImage src={detail.user.avatarUrl ?? undefined} />
                      <AvatarFallback>
                        {(detail.user.name || detail.user.username || 'U')[0]?.toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-semibold flex items-center gap-1.5">
                        {detail.user.name || detail.user.username}
                        <VerifiedBadge verified={detail.user.verified} size="sm" />
                      </div>
                      <div className="text-xs text-muted-foreground">
                        @{detail.user.username} · {detail.user.followerCount ?? 0} followers ·{' '}
                        {detail.user.postCount ?? 0} posts
                      </div>
                    </div>
                  </div>
                  <Badge className="capitalize">{detail.category.replace(/_/g, ' ')}</Badge>
                </div>
              )}

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold uppercase text-muted-foreground">Reason</h4>
                <p className="text-sm whitespace-pre-wrap rounded-md border bg-muted/20 p-3">
                  {detail.reason}
                </p>
              </div>

              {detail.documentUrl && (
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                    Supporting Document
                  </h4>
                  <a
                    href={detail.documentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline inline-flex items-center gap-1"
                  >
                    {detail.documentUrl} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase text-muted-foreground">
                  Recent Posts ({detail.recentPosts.length})
                </h4>
                {detail.recentPosts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No recent posts.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detail.recentPosts.map((p) => (
                      <div key={p.id} className="rounded border p-2.5 text-xs space-y-1">
                        <p className="line-clamp-2">{p.body}</p>
                        <p className="text-muted-foreground">
                          {p.likeCount} likes · {p.commentCount} comments
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detail.status === 'pending' && (
                <DialogFooter className="gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setRejectModalOpen(true)}
                  >
                    <X className="h-4 w-4 mr-1.5" />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    disabled={approveMutation.isPending}
                    onClick={() => approveMutation.mutate(detail.id)}
                  >
                    {approveMutation.isPending ? (
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4 mr-1.5" />
                    )}
                    Approve
                  </Button>
                </DialogFooter>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Reason Modal */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Verification Request</DialogTitle>
            <DialogDescription>
              Provide a clear reason (10–500 characters). The user will see this reason and can
              reapply in 30 days.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            placeholder="Reason for rejection..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            maxLength={500}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={rejectReason.trim().length < 10 || rejectMutation.isPending || !selectedId}
              onClick={() =>
                selectedId &&
                rejectMutation.mutate({ id: selectedId, reason: rejectReason.trim() })
              }
            >
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
