'use client';

import React, { useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Server } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/use-toast';

interface RtmpCredentialsPanelProps {
  rtmpUrl: string;
  streamKey: string;
}

export function RtmpCredentialsPanel({ rtmpUrl, streamKey }: RtmpCredentialsPanelProps) {
  const [revealKey, setRevealKey] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'key' | null>(null);

  const handleCopy = async (field: 'url' | 'key', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1500);
      toast({ title: field === 'url' ? 'Server URL copied' : 'Stream key copied' });
    } catch {
      toast({ variant: 'destructive', title: 'Could not copy to clipboard' });
    }
  };

  return (
    <Card data-testid="rtmp-credentials-panel">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Server className="w-4 h-4 text-primary" />
          OBS / RTMP Broadcast Setup
        </CardTitle>
        <CardDescription>
          Paste these settings into OBS Studio (Settings &rarr; Stream &rarr; Custom) and start streaming before clicking Go Live.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label className="text-xs">Server URL (RTMP)</Label>
          <div className="flex items-center gap-2">
            <Input value={rtmpUrl} readOnly className="font-mono text-xs" data-testid="rtmp-url-input" />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => handleCopy('url', rtmpUrl)}
              aria-label="Copy RTMP URL"
            >
              {copiedField === 'url' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs flex items-center gap-1">
            <KeyRound className="w-3.5 h-3.5" />
            Stream Key (keep secret)
          </Label>
          <div className="flex items-center gap-2">
            <Input
              type={revealKey ? 'text' : 'password'}
              value={streamKey}
              readOnly
              className="font-mono text-xs"
              data-testid="rtmp-key-input"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setRevealKey((v) => !v)}
              aria-label={revealKey ? 'Hide stream key' : 'Reveal stream key'}
            >
              {revealKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => handleCopy('key', streamKey)}
              aria-label="Copy stream key"
            >
              {copiedField === 'key' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
