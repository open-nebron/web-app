'use client';

import * as React from 'react';
import Link from 'next/link';
import { SettingsSection } from '@/components/settings/settings-section';
import { PolicyRadioGroup } from '@/components/settings/policy-radio-group';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '@/lib/chat-api';
import { apiFetch, coreApi } from '@/lib/api';
import { socialApi } from '@/lib/social-api';
import type { PrivacyVisibility, UserPrivacy } from '@/lib/types';
import { useChatStore } from '@/lib/chat-store';
import { PresenceStatusIcon } from '@/components/chat/presence-dot';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';
import { UserX, ChevronRight, Check, Eye, Clock, CheckCheck, Loader2, Lock, SlidersHorizontal, RotateCcw, VolumeX } from 'lucide-react';
import { PROFILE_QUERY_KEY, useProfile } from '@/hooks/use-profile';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const VISIBILITY_OPTIONS: { value: PrivacyVisibility; title: string; description: string }[] = [
  {
    value: 'everyone',
    title: 'Everyone',
    description: 'Visible to everyone on Nebron.',
  },
  {
    value: 'contacts',
    title: 'Contacts',
    description: 'Visible only to users you have ongoing conversations with.',
  },
  {
    value: 'nobody',
    title: 'Nobody',
    description: 'Hidden from everyone. Nobody can see this status.',
  },
];

const PROFILE_PRESENCE_OPTIONS: Array<{
  value: 'everyone' | 'followers' | 'mutuals' | 'nobody';
  title: string;
  description: string;
}> = [
  {
    value: 'everyone',
    title: 'Everyone',
    description: 'Anyone viewing your profile can see your activity status.',
  },
  {
    value: 'followers',
    title: 'People I Follow',
    description: 'Only users who follow your profile can see your status.',
  },
  {
    value: 'mutuals',
    title: 'Mutual Followers',
    description: 'Only people you mutually follow can see your status.',
  },
  {
    value: 'nobody',
    title: 'Nobody',
    description: 'Your profile always appears offline to everyone else.',
  },
];

const STATUS_PICKER_OPTIONS: Array<{
  value: 'active' | 'away' | 'focus' | 'hidden';
  label: string;
}> = [
  { value: 'active', label: 'Active' },
  { value: 'away', label: 'Away' },
  { value: 'focus', label: 'Focus (No notifications)' },
  { value: 'hidden', label: 'Hidden (Appear offline)' },
];

export default function PrivacySettingsPage() {
  const queryClient = useQueryClient();
  const { data: myProfile, isLoading: isProfileLoading } = useProfile();
  const [confirmTargetPrivate, setConfirmTargetPrivate] = React.useState<boolean | null>(null);
  const myPresenceState = useChatStore((s) => s.myPresenceState);
  const setMyPresenceState = useChatStore((s) => s.setMyPresenceState);
  const setMyPresenceOverride = useChatStore((s) => s.setMyPresenceOverride);
  const [focusAutoReply, setFocusAutoReply] = React.useState('');

  React.useEffect(() => {
    if (myProfile?.focus_auto_reply !== undefined) {
      setFocusAutoReply(myProfile.focus_auto_reply ?? '');
    }
  }, [myProfile?.focus_auto_reply]);

  const updateActivityMutation = useMutation({
    mutationFn: (patch: {
      presenceVisibility?: 'everyone' | 'followers' | 'mutuals' | 'nobody';
      focus_auto_reply?: string | null;
      focus_auto_reply_enabled?: boolean;
    }) => coreApi.updateProfile(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
      toast({ title: 'Activity status updated' });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update activity status',
        description: err instanceof Error ? err.message : 'Could not update setting',
      });
    },
  });

  const handleSelectPresenceStatus = async (
    next: 'active' | 'away' | 'focus' | 'hidden'
  ) => {
    const overrideValue = next === 'active' ? null : next;
    setMyPresenceOverride(overrideValue);
    setMyPresenceState(next);
    try {
      await apiFetch('/api/chat/presence/override', {
        method: 'PUT',
        body: JSON.stringify({ state: overrideValue }),
      });
      toast({ title: 'Status updated' });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Failed to update status',
      });
    }
  };

  const togglePrivateMutation = useMutation({
    mutationFn: (nextPrivate: boolean) => coreApi.updateProfile({ isPrivate: nextPrivate }),
    onSuccess: (updated) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
      setConfirmTargetPrivate(null);
      toast({
        title: updated.isPrivate ? 'Account is now private' : 'Account is now public',
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update account privacy',
        description: err instanceof Error ? err.message : 'Could not update setting',
      });
    },
  });

  const { data: blockedData } = useQuery({
    queryKey: ['blocked-users'],
    queryFn: () => chatApi.getBlockedUsers(),
    staleTime: 60 * 1000,
  });

  const { data: privacy, isLoading: isPrivacyLoading } = useQuery<UserPrivacy>({
    queryKey: ['privacy-settings'],
    queryFn: () => coreApi.getPrivacy(),
    staleTime: 60 * 1000,
  });

  const updatePrivacyMutation = useMutation({
    mutationFn: (patch: Partial<UserPrivacy>) => coreApi.updatePrivacy(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(['privacy-settings'], updated);
      toast({
        title: 'Privacy settings updated',
        description: 'Your privacy preferences have been saved.',
      });
    },
    onError: (err: unknown) => {
      const errMsg = err instanceof Error ? err.message : 'Failed to update settings';
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: errMsg,
      });
    },
  });

  const { data: feedbackData, isLoading: isFeedbackLoading } = useQuery({
    queryKey: ['recommendations', 'feedback'],
    queryFn: () => socialApi.listFeedFeedback(),
  });

  const unmuteAuthorMutation = useMutation({
    mutationFn: (authorId: string) => socialApi.deleteFeedFeedback('author', authorId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recommendations', 'feedback'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations', 'feed'] });
      toast({ title: 'Author unmuted', description: 'Their posts may appear in your feed again.' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to unmute author',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    },
  });

  const resetPreferencesMutation = useMutation({
    mutationFn: () => socialApi.resetFeedFeedback(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recommendations', 'feedback'] });
      queryClient.invalidateQueries({ queryKey: ['recommendations', 'feed'] });
      toast({ title: 'Feed preferences reset', description: 'All hidden items and muted authors cleared.' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Failed to reset feed preferences',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    },
  });

  const feedbackItems = feedbackData?.data ?? [];
  const mutedAuthors = feedbackItems.filter((item) => item.targetType === 'author');

  const blockedCount = blockedData?.blocked?.length ?? 0;

  const currentOnline = privacy?.showOnlineStatus || 'everyone';
  const currentLastSeen = privacy?.showLastSeen || 'contacts';
  const currentReadReceipts = privacy?.sendReadReceipts ?? true;

  const handleOnlineChange = (value: PrivacyVisibility) => {
    if (value === currentOnline) return;
    updatePrivacyMutation.mutate({ showOnlineStatus: value });
  };

  const handleLastSeenChange = (value: PrivacyVisibility) => {
    if (value === currentLastSeen) return;
    updatePrivacyMutation.mutate({ showLastSeen: value });
  };

  const handleReadReceiptsToggle = () => {
    updatePrivacyMutation.mutate({ sendReadReceipts: !currentReadReceipts });
  };

  return (
    <SettingsSection
      title="Privacy & Safety"
      description="Manage direct message requests, visibility, and activity indicators."
    >
      {/* Message Requests Policy */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Direct Message Requests</CardTitle>
          <CardDescription>
            Choose who can reach out to you directly in chat.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PolicyRadioGroup />
        </CardContent>
      </Card>

      {/* Blocked Users Link Card */}
      <Card>
        <CardContent className="p-5">
          <Link
            href="/settings/blocked"
            className="flex items-center justify-between group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                <UserX className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                  Blocked Users
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {blockedCount > 0
                    ? `${blockedCount} user${blockedCount === 1 ? '' : 's'} currently blocked`
                    : 'Manage contacts you have blocked'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {blockedCount > 0 && (
                <Badge variant="secondary" className="text-xs">
                  {blockedCount}
                </Badge>
              )}
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        </CardContent>
      </Card>

      {/* Online Status Visibility */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Lock className="w-4 h-4 text-primary" /> Private Account
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                When your account is private, only people you approve can follow you and see your posts, reels, and stories.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant={myProfile?.isPrivate ? 'default' : 'outline'}
              size="sm"
              disabled={isProfileLoading || togglePrivateMutation.isPending}
              onClick={() => setConfirmTargetPrivate(!myProfile?.isPrivate)}
            >
              {togglePrivateMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              {myProfile?.isPrivate ? 'Private' : 'Public'}
            </Button>
          </div>
        </CardHeader>
      </Card>

      <Dialog
        open={confirmTargetPrivate !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmTargetPrivate(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmTargetPrivate ? 'Switch to private account?' : 'Switch to public account?'}
            </DialogTitle>
            <DialogDescription>
              {confirmTargetPrivate
                ? 'Only people you approve will be able to follow you and see your future posts, reels, and stories. Existing followers will stay.'
                : 'Anyone will be able to follow you and view your content. All pending follow requests will be automatically approved.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmTargetPrivate(null)}
              disabled={togglePrivateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={togglePrivateMutation.isPending}
              onClick={() => {
                if (confirmTargetPrivate !== null) {
                  togglePrivateMutation.mutate(confirmTargetPrivate);
                }
              }}
            >
              {togglePrivateMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Activity Status</CardTitle>
          <CardDescription>
            Choose who can see your status on your profile and customize your current status.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Profile Visibility
            </p>
            {PROFILE_PRESENCE_OPTIONS.map((opt) => {
              const selected = (myProfile?.presenceVisibility || 'everyone') === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    updateActivityMutation.mutate({ presenceVisibility: opt.value })
                  }
                  disabled={updateActivityMutation.isPending}
                  className={cn(
                    'w-full flex items-start justify-between p-3 rounded-xl border text-left transition-all',
                    selected
                      ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
                      : 'border-border/60 hover:bg-muted/40 hover:border-border'
                  )}
                >
                  <div className="pr-3">
                    <p className="text-sm font-medium text-foreground">{opt.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{opt.description}</p>
                  </div>
                  <div
                    className={cn(
                      'w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/30'
                    )}
                  >
                    {selected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-2 pt-2 border-t border-border/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Current Status
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STATUS_PICKER_OPTIONS.map((opt) => {
                const selected = myPresenceState === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => void handleSelectPresenceStatus(opt.value)}
                    className={cn(
                      'flex items-center justify-between px-3 py-2.5 rounded-xl border text-left text-sm transition-all',
                      selected
                        ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20 font-medium'
                        : 'border-border/60 hover:bg-muted/40'
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <PresenceStatusIcon state={opt.value} size={14} />
                      <span>{opt.label}</span>
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-border/60">
            <label
              htmlFor="focus-auto-reply-input"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
            >
              Auto-reply message when in Focus mode
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="focus-auto-reply-input"
                value={focusAutoReply}
                onChange={(e) => setFocusAutoReply(e.target.value)}
                placeholder="Auto-reply message when in Focus mode"
                maxLength={300}
              />
              <Button
                type="button"
                size="sm"
                disabled={updateActivityMutation.isPending}
                onClick={() =>
                  updateActivityMutation.mutate({
                    focus_auto_reply: focusAutoReply.trim() || null,
                    focus_auto_reply_enabled: Boolean(focusAutoReply.trim()),
                  })
                }
              >
                Save
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Eye className="w-4 h-4 text-primary" /> Online Status
              </CardTitle>
              <CardDescription>
                Control who can see your active presence status across conversations.
              </CardDescription>
            </div>
            {isPrivacyLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {VISIBILITY_OPTIONS.map((opt) => {
            const isSelected = currentOnline === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleOnlineChange(opt.value)}
                disabled={updatePrivacyMutation.isPending}
                className={cn(
                  'w-full flex items-start justify-between p-3.5 rounded-xl border text-left transition-all',
                  isSelected
                    ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border/60 hover:bg-muted/40 hover:border-border'
                )}
              >
                <div className="pr-3">
                  <p className="text-sm font-medium text-foreground">{opt.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{opt.description}</p>
                </div>
                <div
                  className={cn(
                    'w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors',
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground/30'
                  )}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      {/* Last Seen Visibility */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" /> Last Seen
              </CardTitle>
              <CardDescription>
                Choose who can see when you were last active on Nebron.
              </CardDescription>
            </div>
            {isPrivacyLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {VISIBILITY_OPTIONS.map((opt) => {
            const isSelected = currentLastSeen === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleLastSeenChange(opt.value)}
                disabled={updatePrivacyMutation.isPending}
                className={cn(
                  'w-full flex items-start justify-between p-3.5 rounded-xl border text-left transition-all',
                  isSelected
                    ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border/60 hover:bg-muted/40 hover:border-border'
                )}
              >
                <div className="pr-3">
                  <p className="text-sm font-medium text-foreground">{opt.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{opt.description}</p>
                </div>
                <div
                  className={cn(
                    'w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors',
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground/30'
                  )}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      {/* Read Receipts */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCheck className="w-4 h-4 text-primary" /> Read Receipts
              </CardTitle>
              <CardDescription>
                Let others know when you have read their messages.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-3.5 rounded-xl border bg-muted/20">
            <div className="pr-4">
              <p className="text-sm font-medium text-foreground">Send Read Receipts</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                If disabled, contacts will not see blue double-ticks when you read their messages.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={currentReadReceipts}
              onClick={handleReadReceiptsToggle}
              disabled={updatePrivacyMutation.isPending}
              className={cn(
                'w-11 h-6 rounded-full transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0',
                currentReadReceipts ? 'bg-primary' : 'bg-muted-foreground/30'
              )}
            >
              <span
                className={cn(
                  'block w-4 h-4 rounded-full bg-white transition-transform absolute top-1',
                  currentReadReceipts ? 'right-1' : 'left-1'
                )}
              />
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Feed Preferences & Muted Authors */}
      <Card data-testid="feed-preferences-card">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-primary" /> Feed preferences
              </CardTitle>
              <CardDescription>
                Manage muted authors and negative feed signals across your personalized feed.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={resetPreferencesMutation.isPending || feedbackItems.length === 0}
              onClick={() => resetPreferencesMutation.mutate()}
              className="gap-1.5 shrink-0"
              data-testid="reset-feed-preferences-btn"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset all feed preferences
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {isFeedbackLoading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Loading feed preferences...
            </div>
          ) : mutedAuthors.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No muted authors. Use the 3-dot menu on any feed item to mute an author or hide similar content.
            </p>
          ) : (
            <div className="space-y-2" data-testid="muted-authors-list">
              {mutedAuthors.map((signal) => {
                const displayName =
                  signal.author?.username
                    ? `@${signal.author.username}`
                    : signal.targetId;
                return (
                  <div
                    key={`${signal.targetType}:${signal.targetId}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border bg-muted/20"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <VolumeX className="w-4 h-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{displayName}</p>
                        {signal.author?.name && (
                          <p className="text-xs text-muted-foreground truncate">
                            {signal.author.name}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={unmuteAuthorMutation.isPending}
                      onClick={() => unmuteAuthorMutation.mutate(signal.targetId)}
                      data-testid={`unmute-author-${signal.targetId}`}
                    >
                      Unmute
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {feedbackItems.length > mutedAuthors.length && (
            <p className="text-xs text-muted-foreground">
              Plus {feedbackItems.length - mutedAuthors.length} hidden post/topic{' '}
              {feedbackItems.length - mutedAuthors.length === 1 ? 'signal' : 'signals'}.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Product Analytics & Telemetry Privacy Notice */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Eye className="w-4 h-4 text-primary" /> Product Analytics & Telemetry
          </CardTitle>
          <CardDescription>
            Transparency regarding client telemetry and analytics collection.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="p-3.5 rounded-xl border bg-muted/20 space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs font-semibold bg-background">
                PostHog Analytics
              </Badge>
              <span className="text-xs text-muted-foreground font-medium">Privacy Guaranteed</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              We use PostHog for product analytics to improve the app, detect crashes, and monitor platform performance.
              Nebron strictly respects your privacy: <strong>no message bodies, post bodies, or comment contents are ever collected or transmitted</strong>.
              Only high-level feature engagement metadata (such as timestamps, error codes, and session interactions) is tracked.
            </p>
          </div>
        </CardContent>
      </Card>
    </SettingsSection>
  );
}
