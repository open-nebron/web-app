'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Hash, Megaphone, MessageSquareText, Sparkles, Volume2 } from 'lucide-react';
import type { SpaceChannel, WelcomeScreenConfig } from '@/lib/spaces-api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface WelcomeModalProps {
  spaceId: string;
  spaceName: string;
  welcomeScreen: WelcomeScreenConfig;
  channels: SpaceChannel[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function WelcomeModal({
  spaceId,
  spaceName,
  welcomeScreen,
  channels,
  open,
  onOpenChange,
}: WelcomeModalProps) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<number, string>>({});

  const featuredChannels = channels.filter((c) => welcomeScreen.channels.includes(c.id));

  const renderChannelIcon = (kind: SpaceChannel['kind']) => {
    if (kind === 'announcement') return <Megaphone className="w-4 h-4 text-amber-500 shrink-0" />;
    if (kind === 'forum') return <MessageSquareText className="w-4 h-4 text-sky-500 shrink-0" />;
    if (kind === 'voice') return <Volume2 className="w-4 h-4 text-muted-foreground shrink-0" />;
    return <Hash className="w-4 h-4 text-muted-foreground shrink-0" />;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="welcome-screen-modal">
        <DialogHeader className="space-y-2">
          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <DialogTitle className="text-lg">
            {welcomeScreen.title || `Welcome to ${spaceName}!`}
          </DialogTitle>
          {welcomeScreen.description && (
            <DialogDescription className="whitespace-pre-wrap">
              {welcomeScreen.description}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="space-y-4 py-2">
          {featuredChannels.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Recommended Channels
              </p>
              <div className="space-y-1.5">
                {featuredChannels.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      router.push(`/spaces/${spaceId}/channels/${ch.id}`);
                    }}
                    className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg border bg-card hover:bg-accent/50 transition-colors text-left text-sm"
                  >
                    <span className="flex items-center gap-2 min-w-0 font-medium truncate">
                      {renderChannelIcon(ch.kind)}
                      <span className="truncate">{ch.name}</span>
                    </span>
                    <span className="text-xs text-primary shrink-0">Open</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {welcomeScreen.questions.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Quick Intro (Optional)
              </p>
              {welcomeScreen.questions.map((q, idx) => (
                <div key={idx} className="space-y-1.5">
                  <Label htmlFor={`welcome-q-${idx}`} className="text-xs">
                    {q}
                  </Label>
                  <Input
                    id={`welcome-q-${idx}`}
                    value={answers[idx] || ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))}
                    placeholder="Optional answer..."
                    className="h-8 text-xs"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Skip
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Get Started
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
