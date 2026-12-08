'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Heart,
  Mail,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  Radio,
  UserPlus,
} from 'lucide-react';
import { SettingsSection } from '@/components/settings/settings-section';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';
import {
  notificationsApi,
  subscribeToPush,
  type NotificationPreferences,
} from '@/lib/notifications';
import { cn } from '@/lib/utils';

const CATEGORY_OPTIONS = [
  {
    type: 'chat.message.created',
    title: 'Direct & Group Messages',
    description: 'Receive instant notifications when new chat messages arrive',
    icon: MessageSquare,
  },
  {
    type: 'voice.call.ringing',
    title: 'Incoming Voice & Video Calls',
    description: 'Alert and ring when someone calls you',
    icon: PhoneCall,
  },
  {
    type: 'core.post.liked',
    title: 'Post Likes',
    description: 'Get notified when someone likes your post',
    icon: Heart,
  },
  {
    type: 'core.comment.created',
    title: 'Comments',
    description: 'Get notified when someone comments on your posts or reels',
    icon: MessageCircle,
  },
  {
    type: 'core.user.followed',
    title: 'New Followers',
    description: 'Get notified when someone starts following you',
    icon: UserPlus,
  },
  {
    type: 'core.live.started',
    title: 'Live Streams',
    description: 'Alerts when creators you follow go live',
    icon: Radio,
  },
] as const;

function ToggleButton({
  checked,
  disabled,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-muted'
      )}
    >
      <span
        className={cn(
          'pointer-events-none block h-5 w-5 rounded-full bg-background shadow-sm transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0'
        )}
      />
    </button>
  );
}

export default function NotificationsSettingsPage() {
  const queryClient = useQueryClient();

  const prefsQuery = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () => notificationsApi.getPreferences(),
  });

  const updateMutation = useMutation({
    mutationFn: (
      patch: Partial<Pick<NotificationPreferences, 'emailDigest' | 'pushEnabled' | 'mutedTypes'>>
    ) => notificationsApi.updatePreferences(patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(['notification-prefs'], updated);
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Failed to save preferences',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  const prefs: NotificationPreferences = prefsQuery.data ?? {
    userId: '',
    emailDigest: false,
    pushEnabled: true,
    mutedTypes: [],
  };

  const handleTogglePush = async () => {
    const next = !prefs.pushEnabled;
    await updateMutation.mutateAsync({ pushEnabled: next });
    if (next) {
      const sub = await subscribeToPush().catch(() => null);
      if (sub) {
        toast({ title: 'Push notifications enabled for this browser' });
      } else {
        toast({
          title: 'Browser permission required',
          description: 'Allow notifications in your browser site settings to receive background push alerts.',
        });
      }
    } else {
      toast({ title: 'Push notifications paused' });
    }
  };

  const handleToggleEmailDigest = () => {
    const next = !prefs.emailDigest;
    updateMutation.mutate(
      { emailDigest: next },
      {
        onSuccess: () => {
          toast({
            title: next ? 'Hourly email digest enabled' : 'Hourly email digest disabled',
          });
        },
      }
    );
  };

  const handleToggleCategory = (type: string) => {
    const set = new Set(prefs.mutedTypes);
    if (set.has(type)) {
      set.delete(type);
    } else {
      set.add(type);
    }
    updateMutation.mutate({ mutedTypes: Array.from(set) });
  };

  return (
    <SettingsSection
      title="Notifications"
      description="Control browser push notifications, hourly email digests, and per-category alerts."
    >
      {prefsQuery.isLoading ? (
        <Card>
          <CardContent className="p-6 space-y-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Delivery Channels</CardTitle>
              <CardDescription>
                Choose how Nebron reaches you when the app is closed or inactive.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between p-3.5 rounded-xl border bg-card">
                <div className="flex items-center gap-3 min-w-0 pr-4">
                  <div className="w-8 h-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h5 className="text-sm font-medium text-foreground">
                      Browser Push Notifications
                    </h5>
                    <p className="text-xs text-muted-foreground">
                      Receive instant background alerts via VAPID Web Push even when tabs are closed
                    </p>
                  </div>
                </div>
                <ToggleButton
                  checked={prefs.pushEnabled}
                  disabled={updateMutation.isPending}
                  label="Browser Push Notifications"
                  onToggle={handleTogglePush}
                />
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl border bg-card">
                <div className="flex items-center gap-3 min-w-0 pr-4">
                  <div className="w-8 h-8 rounded-md bg-muted text-foreground flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h5 className="text-sm font-medium text-foreground">Email Digests</h5>
                    <p className="text-xs text-muted-foreground">
                      Send an hourly email summary via Resend if unread notifications remain unseen for over 24 hours
                    </p>
                  </div>
                </div>
                <ToggleButton
                  checked={prefs.emailDigest}
                  disabled={updateMutation.isPending}
                  label="Email Digests"
                  onToggle={handleToggleEmailDigest}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Notification Categories</CardTitle>
              <CardDescription>
                Mute or enable specific notification events across Web and Mobile.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {CATEGORY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const enabled = !prefs.mutedTypes.includes(opt.type);
                return (
                  <div
                    key={opt.type}
                    className="flex items-center justify-between p-3.5 rounded-xl border bg-card"
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-4">
                      <div className="w-8 h-8 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h5 className="text-sm font-medium text-foreground">{opt.title}</h5>
                        <p className="text-xs text-muted-foreground">{opt.description}</p>
                      </div>
                    </div>
                    <ToggleButton
                      checked={enabled}
                      disabled={updateMutation.isPending}
                      label={opt.title}
                      onToggle={() => handleToggleCategory(opt.type)}
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </>
      )}
    </SettingsSection>
  );
}
