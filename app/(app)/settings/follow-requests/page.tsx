'use client';

import * as React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, UserPlus, X } from 'lucide-react';
import { socialApi } from '@/lib/social-api';
import { useChatStore } from '@/lib/chat-store';
import { SettingsSection } from '@/components/settings/settings-section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function FollowRequestsSettingsPage() {
  const queryClient = useQueryClient();
  const setPendingFollowRequestsCount = useChatStore((s) => s.setPendingFollowRequestsCount);
  const [confirmCancelId, setConfirmCancelId] = React.useState<string | null>(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = React.useState<string | null>(null);

  const { data: incomingData, isLoading: loadingIncoming } = useQuery({
    queryKey: ['incoming-follow-requests'],
    queryFn: () => socialApi.listIncomingRequests({ limit: 30 }),
  });

  const { data: outgoingData, isLoading: loadingOutgoing } = useQuery({
    queryKey: ['outgoing-follow-requests'],
    queryFn: () => socialApi.listOutgoingRequests({ limit: 30 }),
  });

  const incoming = incomingData?.data || [];
  const outgoing = outgoingData?.data || [];

  React.useEffect(() => {
    if (incomingData?.data) {
      setPendingFollowRequestsCount(incomingData.data.length);
    }
  }, [incomingData, setPendingFollowRequestsCount]);

  const approveMutation = useMutation({
    mutationFn: (id: string) => socialApi.approveFollowRequest(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      toast({ title: 'Approved' });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Could not approve request',
        description: err instanceof Error ? err.message : 'Failed to approve',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => socialApi.cancelFollowRequest(id),
    onSuccess: () => {
      setConfirmCancelId(null);
      queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
      // Model B: silent deny, no toast
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (id: string) => socialApi.withdrawFollowRequest(id),
    onSuccess: () => {
      setConfirmWithdrawId(null);
      queryClient.invalidateQueries({ queryKey: ['outgoing-follow-requests'] });
      queryClient.invalidateQueries({ queryKey: ['follow-status'] });
      toast({ title: 'Request withdrawn' });
    },
  });

  return (
    <SettingsSection
      title="Follow requests"
      description="Manage incoming follow requests to your private account and outgoing requests you have sent."
    >
      <Tabs defaultValue="incoming" className="w-full">
        <TabsList className="grid w-full max-w-xs grid-cols-2 mb-4">
          <TabsTrigger value="incoming">Incoming ({incoming.length})</TabsTrigger>
          <TabsTrigger value="sent">Sent ({outgoing.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="incoming" className="space-y-2">
          {loadingIncoming ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              <span>Loading requests...</span>
            </div>
          ) : incoming.length === 0 ? (
            <div className="border rounded-xl p-10 text-center bg-card">
              <UserPlus className="h-8 w-8 mx-auto text-muted-foreground/60 mb-2" />
              <p className="text-sm font-medium">No pending requests</p>
            </div>
          ) : (
            incoming.map((item) => {
              const display = item.requester.name || item.requester.username;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border bg-card"
                >
                  <Link href={`/${item.requester.username}`} className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarImage src={item.requester.avatarUrl || undefined} alt={item.requester.username} />
                      <AvatarFallback>{display.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-medium text-sm truncate">
                        <span className="truncate">{display}</span>
                        <VerifiedBadge verified={item.requester.verified} size="sm" />
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        @{item.requester.username} · {item.requester.followerCount} followers
                      </p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      disabled={approveMutation.isPending}
                      onClick={() => approveMutation.mutate(item.id)}
                    >
                      <Check className="h-4 w-4 mr-1" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={cancelMutation.isPending}
                      onClick={() => setConfirmCancelId(item.id)}
                    >
                      <X className="h-4 w-4 mr-1" />
                      Cancel
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="sent" className="space-y-2">
          {loadingOutgoing ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              <span>Loading requests...</span>
            </div>
          ) : outgoing.length === 0 ? (
            <div className="border rounded-xl p-10 text-center bg-card">
              <UserPlus className="h-8 w-8 mx-auto text-muted-foreground/60 mb-2" />
              <p className="text-sm font-medium">You haven&apos;t sent any requests</p>
            </div>
          ) : (
            outgoing.map((item) => {
              const display = item.target.name || item.target.username;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl border bg-card"
                >
                  <Link href={`/${item.target.username}`} className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarImage src={item.target.avatarUrl || undefined} alt={item.target.username} />
                      <AvatarFallback>{display.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-medium text-sm truncate">
                        <span className="truncate">{display}</span>
                        <VerifiedBadge verified={item.target.verified} size="sm" />
                      </div>
                      <p className="text-xs text-muted-foreground truncate">@{item.target.username}</p>
                    </div>
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={withdrawMutation.isPending}
                    onClick={() => setConfirmWithdrawId(item.id)}
                  >
                    Withdraw
                  </Button>
                </div>
              );
            })
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={confirmCancelId !== null} onOpenChange={(o) => !o && setConfirmCancelId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deny this request?</DialogTitle>
            <DialogDescription>They won&apos;t be notified.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmCancelId(null)}>
              Keep
            </Button>
            <Button
              variant="destructive"
              disabled={cancelMutation.isPending}
              onClick={() => confirmCancelId && cancelMutation.mutate(confirmCancelId)}
            >
              Deny request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmWithdrawId !== null} onOpenChange={(o) => !o && setConfirmWithdrawId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw this request?</DialogTitle>
            <DialogDescription>Your pending follow request will be cancelled.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmWithdrawId(null)}>
              Keep
            </Button>
            <Button
              variant="destructive"
              disabled={withdrawMutation.isPending}
              onClick={() => confirmWithdrawId && withdrawMutation.mutate(confirmWithdrawId)}
            >
              Withdraw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
