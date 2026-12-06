'use client';

import * as React from 'react';
import Link from 'next/link';
import { BarChart3, Lock, Loader2, ArrowUpRight, Info } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SettingsSection } from '@/components/settings/settings-section';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { coreApi } from '@/lib/api';
import { applyCreatorStudioToggle, canAccessCreatorStudio } from '@/lib/creator-studio';
import { PROFILE_QUERY_KEY, useProfile } from '@/hooks/use-profile';
import type { UserProfile } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function CreatorStudioSettingsPage() {
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useProfile();
  const [confirmDisableOpen, setConfirmDisableOpen] = React.useState(false);

  const isPrivate = Boolean(profile?.isPrivate);
  const isEnabled = Boolean(profile?.enableCreatorStudio);
  const canOpenStudio = canAccessCreatorStudio(profile);

  const toggleMutation = useMutation({
    mutationFn: (nextEnabled: boolean) =>
      coreApi.updateProfile({ enableCreatorStudio: nextEnabled }),
    onMutate: async (nextEnabled) => {
      await queryClient.cancelQueries({ queryKey: PROFILE_QUERY_KEY });
      const previous = queryClient.getQueryData<UserProfile>(PROFILE_QUERY_KEY);
      if (previous) {
        queryClient.setQueryData(
          PROFILE_QUERY_KEY,
          applyCreatorStudioToggle(previous, nextEnabled)
        );
      }
      return { previous };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: PROFILE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      setConfirmDisableOpen(false);
      toast({
        title: updated.enableCreatorStudio
          ? 'Creator Studio enabled'
          : 'Creator Studio disabled',
        description: updated.enableCreatorStudio
          ? 'Creator Studio is now visible in your sidebar.'
          : 'Your analytics data is hidden and can be re-enabled anytime.',
      });
    },
    onError: (err: unknown, _nextEnabled, context) => {
      if (context?.previous) {
        queryClient.setQueryData(PROFILE_QUERY_KEY, context.previous);
      }
      setConfirmDisableOpen(false);
      toast({
        variant: 'destructive',
        title: 'Failed to update Creator Studio setting',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    },
  });

  const handleToggleClick = () => {
    if (isLoading || toggleMutation.isPending || isPrivate) return;
    if (isEnabled) {
      setConfirmDisableOpen(true);
    } else {
      toggleMutation.mutate(true);
    }
  };

  return (
    <SettingsSection
      title="Creator Studio"
      description="Control access to creator analytics, audience insights, and performance reports."
    >
      {isPrivate && (
        <Card
          className="border-amber-500/40 bg-amber-500/5"
          data-testid="creator-studio-private-banner"
        >
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Enable your public profile first
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Creator Studio is only available for public accounts. Your account is currently private.
                </p>
              </div>
            </div>
            <Link
              href="/settings/privacy"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline shrink-0"
              data-testid="creator-studio-privacy-link"
            >
              <span>Privacy settings</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                <span>Enable Creator Studio</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Show Creator Studio in the sidebar and unlock post, reel, story, live, and audience analytics.
              </CardDescription>
            </div>
            {toggleMutation.isPending && (
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground shrink-0" />
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3.5 rounded-xl border bg-muted/20">
            <div className="pr-4">
              <p className="text-sm font-medium text-foreground">Enable Creator Studio</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isPrivate
                  ? 'Disabled while your account is private.'
                  : isEnabled
                  ? 'Analytics dashboard and reports are active.'
                  : 'Off by default. Turn on whenever you want creator analytics.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isEnabled}
              aria-label="Enable Creator Studio"
              data-testid="creator-studio-toggle"
              disabled={isLoading || toggleMutation.isPending || isPrivate}
              onClick={handleToggleClick}
              className={cn(
                'w-11 h-6 rounded-full transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0',
                isEnabled ? 'bg-primary' : 'bg-muted-foreground/30',
                (isLoading || isPrivate) && 'opacity-50 cursor-not-allowed'
              )}
            >
              <span
                className={cn(
                  'block w-4 h-4 rounded-full bg-white transition-transform absolute top-1',
                  isEnabled ? 'right-1' : 'left-1'
                )}
              />
            </button>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-muted-foreground px-1">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground" />
            <p>
              For public accounts, basic content metrics continue collecting in the background so historical performance is available if you enable Creator Studio later.
            </p>
          </div>

          {canOpenStudio && (
            <div className="pt-1">
              <Button asChild size="sm" variant="outline" data-testid="open-creator-studio-btn">
                <Link href="/analytics" className="gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Open Creator Studio</span>
                </Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={confirmDisableOpen}
        onOpenChange={(open) => {
          if (!open && !toggleMutation.isPending) setConfirmDisableOpen(false);
        }}
      >
        <DialogContent data-testid="creator-studio-disable-dialog">
          <DialogHeader>
            <DialogTitle>Disable Creator Studio?</DialogTitle>
            <DialogDescription>
              Your analytics data will be hidden. Data continues to be collected and will reappear if you re-enable.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDisableOpen(false)}
              disabled={toggleMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              data-testid="confirm-disable-creator-studio"
              disabled={toggleMutation.isPending}
              onClick={() => toggleMutation.mutate(false)}
            >
              {toggleMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Disable Creator Studio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
