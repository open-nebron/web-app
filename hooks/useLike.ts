'use client';

import { useState, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { socialApi } from '@/lib/social-api';
import { reelsApi } from '@/lib/reels-api';
import { toast } from '@/components/ui/use-toast';

export function useLike(
  postId: string,
  initialLiked: boolean = false,
  initialCount: number = 0,
  contentType: 'post' | 'reel' = 'post'
) {
  const queryClient = useQueryClient();
  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialCount);
  const lastToggleRef = useRef(0);

  useEffect(() => {
    setLiked(initialLiked);
  }, [initialLiked]);

  useEffect(() => {
    setLikeCount(initialCount);
  }, [initialCount]);

  const invalidateRelated = () => {
    if (contentType === 'reel') {
      queryClient.invalidateQueries({ queryKey: ['reel', postId] });
      queryClient.invalidateQueries({ queryKey: ['reels'] });
    } else {
      queryClient.invalidateQueries({ queryKey: ['post', postId] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    }
    queryClient.invalidateQueries({ queryKey: ['feed'] });
    queryClient.invalidateQueries({ queryKey: ['recommendations'] });
  };

  const likeMutation = useMutation({
    mutationFn: async () => {
      if (contentType === 'reel') {
        await reelsApi.likeReel(postId);
      } else {
        await socialApi.likePost(postId);
      }
    },
    onMutate: () => {
      setLiked(true);
      setLikeCount((prev) => prev + 1);
    },
    onError: (error: { message?: string }) => {
      setLiked(initialLiked);
      setLikeCount(initialCount);
      toast({
        variant: 'destructive',
        title: 'Like failed',
        description: error.message || `Could not like ${contentType}`,
      });
    },
    onSettled: invalidateRelated,
  });

  const unlikeMutation = useMutation({
    mutationFn: async () => {
      if (contentType === 'reel') {
        await reelsApi.unlikeReel(postId);
      } else {
        await socialApi.unlikePost(postId);
      }
    },
    onMutate: () => {
      setLiked(false);
      setLikeCount((prev) => Math.max(0, prev - 1));
    },
    onError: (error: { message?: string }) => {
      setLiked(initialLiked);
      setLikeCount(initialCount);
      toast({
        variant: 'destructive',
        title: 'Unlike failed',
        description: error.message || `Could not unlike ${contentType}`,
      });
    },
    onSettled: invalidateRelated,
  });

  const toggleLike = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (likeMutation.isPending || unlikeMutation.isPending) {
      return;
    }
    const now = Date.now();
    if (now - lastToggleRef.current < 350) {
      return;
    }
    lastToggleRef.current = now;
    if (liked) {
      unlikeMutation.mutate();
    } else {
      likeMutation.mutate();
    }
  };

  return {
    liked,
    likeCount,
    isLoading: likeMutation.isPending || unlikeMutation.isPending,
    toggleLike,
  };
}
