'use client';

import React, { useState } from 'react';
import { Check, Loader2, X, UserCheck } from 'lucide-react';
import {
  useApproveJoinRequest,
  useRejectJoinRequest,
  useSpaceJoinRequests,
} from '@/hooks/useSpaces';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/use-toast';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { normalizeStorageUrl } from '@/lib/utils';

export function JoinRequestsTab({
  spaceId,
  canManageSpace,
}: {
  spaceId: string;
  canManageSpace: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState<'pending' | 'accepted' | 'rejected'>('pending');
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const { data, isLoading } = useSpaceJoinRequests(spaceId, statusFilter, canManageSpace);
  const approveMutation = useApproveJoinRequest(spaceId);
  const rejectMutation = useRejectJoinRequest(spaceId);

  if (!canManageSpace) {
    return (
      <p className="text-sm text-muted-foreground">
        Requires Manage Space permission to review join requests.
      </p>
    );
  }

  const requests = data?.data || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-base">Join Requests</h3>
          <p className="text-xs text-muted-foreground">
            Review membership requests when space visibility is set to Private.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {(['pending', 'accepted', 'rejected'] as const).map((st) => (
            <Button
              key={st}
              type="button"
              size="sm"
              variant={statusFilter === st ? 'default' : 'outline'}
              className="capitalize h-8 text-xs"
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading requests...
        </div>
      ) : requests.length === 0 ? (
        <Card className="border-dashed">
          <CardHeader className="py-8 text-center">
            <UserCheck className="w-8 h-8 text-muted-foreground mx-auto mb-1" />
            <CardTitle className="text-sm">No {statusFilter} requests</CardTitle>
            <CardDescription>
              Incoming join requests for private spaces appear here.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0 divide-y">
            {requests.map((req) => {
              const displayName = req.user.name || req.user.username || req.userId.slice(0, 8);
              return (
                <div
                  key={req.id}
                  data-testid={`join-request-row-${req.id}`}
                  className="flex items-center justify-between gap-3 p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="w-9 h-9 border shrink-0">
                      {req.user.avatarUrl && (
                        <AvatarImage src={normalizeStorageUrl(req.user.avatarUrl)} alt={displayName} />
                      )}
                      <AvatarFallback>{(displayName[0] || 'U').toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-medium truncate">{displayName}</span>
                        <VerifiedBadge verified={req.user.verified} size="sm" />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Requested {new Date(req.createdAt).toLocaleString()}
                      </p>
                      {req.rejectionReason && (
                        <p className="text-xs text-destructive mt-0.5">
                          Reason: {req.rejectionReason}
                        </p>
                      )}
                    </div>
                  </div>

                  {req.status === 'pending' ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        disabled={approveMutation.isPending}
                        onClick={async () => {
                          await approveMutation.mutateAsync(req.id);
                          toast({ title: `Approved ${displayName}` });
                        }}
                        data-testid={`approve-request-${req.id}`}
                      >
                        <Check className="w-3.5 h-3.5 mr-1" /> Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-destructive"
                        onClick={() => {
                          setRejectTargetId(req.id);
                          setRejectReason('');
                        }}
                        data-testid={`reject-request-${req.id}`}
                      >
                        <X className="w-3.5 h-3.5 mr-1" /> Reject
                      </Button>
                    </div>
                  ) : (
                    <Badge variant="secondary" className="capitalize">
                      {req.status}
                    </Badge>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(rejectTargetId)} onOpenChange={(o) => !o && setRejectTargetId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Join Request</DialogTitle>
            <DialogDescription>Optionally provide a reason shown to admins.</DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Optional reason..."
            maxLength={300}
            rows={3}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRejectTargetId(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={rejectMutation.isPending || !rejectTargetId}
              onClick={async () => {
                if (!rejectTargetId) return;
                await rejectMutation.mutateAsync({
                  requestId: rejectTargetId,
                  reason: rejectReason.trim() || null,
                });
                toast({ title: 'Request rejected' });
                setRejectTargetId(null);
              }}
            >
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
