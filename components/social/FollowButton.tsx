'use client';

import * as React from 'react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useFollow } from '@/hooks/useFollow';
import { useProfile } from '@/hooks/use-profile';
import type { FollowSourceType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { triggerHaptic } from '@/lib/haptics';
import { UserPlus, UserCheck, UserX, Clock } from 'lucide-react';

interface FollowButtonProps {
  userId: string;
  initialIsFollowing?: boolean;
  initialFollowerCount?: number;
  followSource?: FollowSourceType;
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
  onFollowChange?: (isFollowing: boolean, newCount: number) => void;
}

export function FollowButton({
  userId,
  initialIsFollowing = false,
  initialFollowerCount = 0,
  followSource = 'other',
  size = 'default',
  className,
  onFollowChange,
}: FollowButtonProps) {
  const { data: myProfile } = useProfile();
  const [isHovered, setIsHovered] = useState(false);
  const [confirmWithdrawOpen, setConfirmWithdrawOpen] = useState(false);

  const {
    isFollowing,
    hasPendingRequest,
    followerCount,
    isLoading,
    toggleFollow,
    withdrawRequest,
  } = useFollow(userId, initialIsFollowing, initialFollowerCount, followSource);

  React.useEffect(() => {
    if (onFollowChange) {
      onFollowChange(isFollowing, followerCount);
    }
  }, [isFollowing, followerCount, onFollowChange]);

  if (myProfile?.userId && myProfile.userId === userId) {
    return null;
  }

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    triggerHaptic('light');
    toggleFollow();
  };

  if (hasPendingRequest) {
    return (
      <Popover open={confirmWithdrawOpen} onOpenChange={setConfirmWithdrawOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="secondary"
            size={size}
            disabled={isLoading}
            onClick={(e) => {
              e.stopPropagation();
            }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            className={cn('min-w-[105px]', className)}
          >
            <Clock className="w-4 h-4 mr-1.5" />
            {isHovered ? 'Withdraw' : 'Requested'}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-56 p-3" onClick={(e) => e.stopPropagation()}>
          <p className="text-xs font-medium mb-2">Cancel follow request?</p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmWithdrawOpen(false)}
            >
              Keep
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isLoading}
              onClick={() => {
                setConfirmWithdrawOpen(false);
                withdrawRequest();
              }}
            >
              Cancel request
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  if (isFollowing) {
    return (
      <Button
        variant={isHovered ? 'destructive' : 'outline'}
        size={size}
        disabled={isLoading}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={handleClick}
        className={cn(
          'transition-colors duration-150 min-w-[100px] rounded-full',
          isHovered
            ? 'border-destructive text-destructive-foreground hover:bg-destructive'
            : 'border-border text-foreground hover:bg-muted',
          className
        )}
      >
        {isHovered ? (
          <>
            <UserX className="w-4 h-4 mr-1.5" />
            Unfollow
          </>
        ) : (
          <>
            <UserCheck className="w-4 h-4 mr-1.5 text-foreground" />
            Following
          </>
        )}
      </Button>
    );
  }

  return (
    <Button
      variant="default"
      size={size}
      disabled={isLoading}
      onClick={handleClick}
      className={cn('min-w-[84px] rounded-full', className)}
    >
      <UserPlus className="w-3.5 h-3.5 mr-1.5" />
      Follow
    </Button>
  );
}
