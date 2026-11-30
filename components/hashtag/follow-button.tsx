'use client';

import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { hashtagsApi } from '@/lib/hashtags-api';

export interface HashtagFollowButtonProps {
  tag: string;
  initialFollowed: boolean;
  disabled?: boolean;
  onChange?: (followed: boolean) => void;
}

export function HashtagFollowButton({
  tag,
  initialFollowed,
  disabled = false,
  onChange,
}: HashtagFollowButtonProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [followed, setFollowed] = React.useState(initialFollowed);

  React.useEffect(() => {
    setFollowed(initialFollowed);
  }, [initialFollowed]);

  const mutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (next) {
        await hashtagsApi.follow(tag);
      } else {
        await hashtagsApi.unfollow(tag);
      }
      return next;
    },
    onSuccess: (next) => {
      setFollowed(next);
      onChange?.(next);
      queryClient.invalidateQueries({ queryKey: ['hashtag-summary', tag] });
      queryClient.invalidateQueries({ queryKey: ['followed-hashtags'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (err: any) => {
      toast({
        title: 'Action failed',
        description: err?.message || 'Unable to update hashtag follow state.',
        variant: 'destructive',
      });
    },
  });

  return (
    <Button
      type="button"
      size="sm"
      variant={followed ? 'outline' : 'default'}
      disabled={disabled || mutation.isPending}
      onClick={() => mutation.mutate(!followed)}
      data-testid={`follow-hashtag-${tag}`}
    >
      {mutation.isPending ? (
        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
      ) : followed ? (
        <Check className="h-3.5 w-3.5 mr-1.5" />
      ) : (
        <Plus className="h-3.5 w-3.5 mr-1.5" />
      )}
      {followed ? 'Following' : 'Follow'}
    </Button>
  );
}
