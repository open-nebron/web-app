'use client';

import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { socialApi } from '@/lib/social-api';
import type { FollowSourceType } from '@/lib/types';
import { toast } from '@/components/ui/use-toast';

export function useFollow(
  userId: string,
  initialIsFollowing: boolean = false,
  initialFollowerCount: number = 0,
  source: FollowSourceType = 'other'
) {
  const queryClient = useQueryClient();
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [isPrivateTarget, setIsPrivateTarget] = useState(false);
  const [followerCount, setFollowerCount] = useState(initialFollowerCount);

  const { data: followStatus } = useQuery({
    queryKey: ['follow-status', userId],
    queryFn: () => socialApi.getFollowStatus(userId),
    enabled: Boolean(userId),
    staleTime: 30 * 1000,
  });

  useEffect(() => {
    setIsFollowing(initialIsFollowing);
  }, [initialIsFollowing]);

  useEffect(() => {
    setFollowerCount(initialFollowerCount);
  }, [initialFollowerCount]);

  useEffect(() => {
    if (followStatus) {
      setIsFollowing(followStatus.isFollowing);
      setHasPendingRequest(followStatus.hasPendingRequest);
      setPendingRequestId(followStatus.pendingRequestId);
      setIsPrivateTarget(followStatus.isPrivate);
    }
  }, [followStatus]);

  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: ['follow-status', userId] });
    queryClient.invalidateQueries({ queryKey: ['profile'] });
    queryClient.invalidateQueries({ queryKey: ['user', userId] });
    queryClient.invalidateQueries({ queryKey: ['user-by-username'] });
    queryClient.invalidateQueries({ queryKey: ['followers', userId] });
    queryClient.invalidateQueries({ queryKey: ['following'] });
    queryClient.invalidateQueries({ queryKey: ['suggestions'] });
    queryClient.invalidateQueries({ queryKey: ['outgoing-follow-requests'] });
  };

  const followMutation = useMutation({
    mutationFn: () => socialApi.follow(userId, source),
    onSuccess: (res) => {
      if (res && res.status === 'requested') {
        setIsFollowing(false);
        setHasPendingRequest(true);
        setPendingRequestId(res.requestId || null);
      } else {
        setIsFollowing(true);
        setHasPendingRequest(false);
        setPendingRequestId(null);
        setFollowerCount((prev) => prev + 1);
      }
    },
    onError: (error: { message?: string }) => {
      toast({
        variant: 'destructive',
        title: 'Follow failed',
        description: error.message || 'Could not follow user',
      });
    },
    onSettled: invalidateRelated,
  });

  const unfollowMutation = useMutation({
    mutationFn: () => socialApi.unfollow(userId),
    onMutate: () => {
      setIsFollowing(false);
      setFollowerCount((prev) => Math.max(0, prev - 1));
    },
    onError: (error: { message?: string }) => {
      setIsFollowing(true);
      setFollowerCount((prev) => prev + 1);
      toast({
        variant: 'destructive',
        title: 'Unfollow failed',
        description: error.message || 'Could not unfollow user',
      });
    },
    onSettled: invalidateRelated,
  });

  const withdrawMutation = useMutation({
    mutationFn: (reqId: string) => socialApi.withdrawFollowRequest(reqId),
    onMutate: () => {
      setHasPendingRequest(false);
      setPendingRequestId(null);
    },
    onError: (error: { message?: string }) => {
      toast({
        variant: 'destructive',
        title: 'Could not withdraw request',
        description: error.message || 'Failed to withdraw follow request',
      });
    },
    onSettled: invalidateRelated,
  });

  const toggleFollow = () => {
    if (isFollowing) {
      unfollowMutation.mutate();
    } else if (hasPendingRequest && pendingRequestId) {
      withdrawMutation.mutate(pendingRequestId);
    } else {
      followMutation.mutate();
    }
  };

  return {
    isFollowing,
    hasPendingRequest,
    pendingRequestId,
    isPrivateTarget,
    followerCount,
    isLoading:
      followMutation.isPending || unfollowMutation.isPending || withdrawMutation.isPending,
    toggleFollow,
    withdrawRequest: () => {
      if (pendingRequestId) withdrawMutation.mutate(pendingRequestId);
    },
  };
}
