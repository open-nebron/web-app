'use client';

import React, { useState, useEffect } from 'react';
import { useUser } from '@/hooks/use-user';
import { useCallStore } from '@/lib/call-store';
import { voiceApi } from '@/lib/voice-api';
import { soundEffects } from '@/lib/sound-effects';
import { CallIdentity } from './call-identity';
import { Button } from '@/components/ui/button';
import { PhoneOff, Loader2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface OutgoingCallScreenProps {
  callId: string;
  calleeId: string;
  roomName: string;
  startedAt: string;
  mode?: 'audio' | 'video';
}

export function OutgoingCallScreen({
  callId,
  calleeId,
  startedAt,
  mode = 'audio',
}: OutgoingCallScreenProps) {
  const { reset } = useCallStore();
  const { data: callee } = useUser(calleeId);
  const [isCancelling, setIsCancelling] = useState(false);
  const [ringingSeconds, setRingingSeconds] = useState(0);

  // 1s duration timer + outgoing ringback tone
  useEffect(() => {
    soundEffects.startRingback();
    const timer = setInterval(() => {
      setRingingSeconds((s) => s + 1);
    }, 1000);
    return () => {
      soundEffects.stopRingback();
      clearInterval(timer);
    };
  }, []);

  // 45s auto-timeout matching backend call-timeout
  useEffect(() => {
    const timeout = setTimeout(async () => {
      toast({
        title: 'No answer',
        description: 'The call was not answered.',
      });
      try {
        await voiceApi.endCall(callId);
      } catch {
        // Ignore
      }
      reset();
    }, 45000);

    return () => clearTimeout(timeout);
  }, [callId, reset]);

  const handleCancel = async () => {
    try {
      setIsCancelling(true);
      await voiceApi.endCall(callId);
    } catch {
      // Best-effort
    } finally {
      reset();
    }
  };

  const displayName = callee?.name || callee?.username || 'Calling...';

  const formattedTime = `${Math.floor(ringingSeconds / 60)}:${(ringingSeconds % 60)
    .toString()
    .padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-background border shadow-2xl rounded-3xl p-4 text-center space-y-4 flex flex-col items-center">
        <CallIdentity name={displayName} user={callee} ringing video={mode === 'video'}
          status={mode === 'video' ? "Calling · Video" : "Calling · Voice"} time={formattedTime} />

        {/* Cancel Button */}
        <div className="pt-2">
          <div className="flex flex-col items-center gap-1.5">
            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="w-14 h-14 rounded-full shadow-md hover:scale-105 transition-transform"
              onClick={handleCancel}
              disabled={isCancelling}
              aria-label="Cancel call"
              title="Cancel call"
            >
              {isCancelling ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <PhoneOff className="w-6 h-6" />
              )}
            </Button>
            <span className="text-xs text-muted-foreground font-medium">Cancel</span>
          </div>
        </div>
      </div>
    </div>
  );
}
