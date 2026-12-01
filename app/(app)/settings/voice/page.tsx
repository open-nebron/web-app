'use client';

import React, { useEffect, useState } from 'react';
import { Keyboard, Loader2, Mic, Moon } from 'lucide-react';
import { SettingsSection } from '@/components/settings/settings-section';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';
import { useUpdateVoicePreferences, useVoicePreferences } from '@/hooks/useSpaces';
import { useSpacesStore } from '@/lib/spaces-store';

export default function VoiceSettingsPage() {
  const { data: prefs, isLoading } = useVoicePreferences();
  const updatePrefsMutation = useUpdateVoicePreferences();
  const setStoreVoicePrefs = useSpacesStore((s) => s.setVoicePrefs);

  const [pushToTalk, setPushToTalk] = useState(false);
  const [pttKey, setPttKey] = useState('`');
  const [afkAutoMove, setAfkAutoMove] = useState(true);
  const [capturingKey, setCapturingKey] = useState(false);

  useEffect(() => {
    if (!prefs) return;
    setPushToTalk(prefs.pushToTalk);
    setPttKey(prefs.pttKey || '`');
    setAfkAutoMove(prefs.afkAutoMove);
    setStoreVoicePrefs({
      pushToTalk: prefs.pushToTalk,
      pttKey: prefs.pttKey || '`',
      afkAutoMove: prefs.afkAutoMove,
    });
  }, [prefs, setStoreVoicePrefs]);

  useEffect(() => {
    if (!capturingKey) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const nextKey = e.key === ' ' ? 'Space' : e.key;
      setPttKey(nextKey);
      setCapturingKey(false);
      updatePrefsMutation
        .mutateAsync({ pttKey: nextKey })
        .then(() => {
          setStoreVoicePrefs({ pttKey: nextKey });
          toast({ title: 'Push-to-talk key updated', description: `Bound to "${nextKey}"` });
        })
        .catch(() => {
          toast({ variant: 'destructive', title: 'Could not save keybind' });
        });
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [capturingKey, updatePrefsMutation, setStoreVoicePrefs]);

  const handleTogglePtt = async (next: boolean) => {
    setPushToTalk(next);
    setStoreVoicePrefs({ pushToTalk: next });
    try {
      await updatePrefsMutation.mutateAsync({ pushToTalk: next });
      toast({
        title: next ? 'Push-to-Talk enabled' : 'Voice Activity enabled',
        description: next ? `Hold "${pttKey}" while talking.` : 'Mic transmits automatically.',
      });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to save voice mode' });
    }
  };

  const handleToggleAfk = async (next: boolean) => {
    setAfkAutoMove(next);
    setStoreVoicePrefs({ afkAutoMove: next });
    try {
      await updatePrefsMutation.mutateAsync({ afkAutoMove: next });
      toast({
        title: next ? 'AFK auto-move enabled' : 'AFK auto-move disabled',
      });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to save AFK preference' });
    }
  };

  return (
    <SettingsSection
      title="Voice & Audio"
      description="Configure push-to-talk input mode and space AFK behavior."
    >
      {isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading voice settings...
        </div>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Mic className="w-4 h-4 text-primary" /> Input Mode (Push-to-Talk)
              </CardTitle>
              <CardDescription>
                Choose between open microphone voice activity or push-to-talk key hold.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleTogglePtt(false)}
                  data-testid="voice-mode-vad"
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    !pushToTalk
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'hover:bg-accent/40'
                  }`}
                >
                  <p className="font-semibold text-sm">Voice Activity</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Microphone stays active unless you manually mute.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleTogglePtt(true)}
                  data-testid="voice-mode-ptt"
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    pushToTalk
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'hover:bg-accent/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-sm">Push-to-Talk</p>
                    <Badge variant="secondary" className="text-[10px]">
                      PTT
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Muted by default. Unmutes only while holding your keybind.
                  </p>
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Keyboard className="w-4 h-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">Push-to-Talk Keybind</p>
                    <p className="text-xs text-muted-foreground">
                      Default is backtick (`). Click to assign any key.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant={capturingKey ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setCapturingKey((v) => !v)}
                  data-testid="ptt-keybind-btn"
                  className="font-mono min-w-[96px]"
                >
                  {capturingKey ? 'Press key...' : pttKey}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Moon className="w-4 h-4 text-primary" /> AFK Behavior
              </CardTitle>
              <CardDescription>
                Control whether spaces can move you to their AFK channel when muted and inactive.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label className="flex items-center justify-between gap-4 p-3 rounded-xl border cursor-pointer hover:bg-accent/30 transition-colors">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Allow automatic AFK move</p>
                  <p className="text-xs text-muted-foreground">
                    Disable this if you stay muted while listening without wanting to be moved.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={afkAutoMove}
                  onChange={(e) => handleToggleAfk(e.target.checked)}
                  data-testid="afk-automove-toggle"
                  className="h-4 w-4 accent-primary"
                />
              </label>
            </CardContent>
          </Card>
        </div>
      )}
    </SettingsSection>
  );
}
