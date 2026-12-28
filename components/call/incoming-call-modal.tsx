'use client';

import React, { useState, useEffect } from 'react';
import { useUser } from '@/hooks/use-user';
import { useCallStore } from '@/lib/call-store';
import { voiceApi } from '@/lib/voice-api';
import { ringtone } from '@/lib/ringtone';
import { CallIdentity } from './call-identity';
import { Button } from '@/components/ui/button';
import { Phone, PhoneOff, Loader2, MicOff } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface IncomingCallModalProps {
  callId: string;
  callerId: string;
  roomName: string;
  startedAt: string;
  mode?: 'audio' | 'video';
}

export function IncomingCallModal({
  callId,
  callerId,
  roomName,
  startedAt,
  mode = 'audio',
}: IncomingCallModalProps) {
  const { setState, reset } = useCallStore();
  const { data: caller, isLoading } = useUser(callerId);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);
  const [ringSeconds, setRingSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setRingSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleAccept = async () => {
    try {
      setIsAccepting(true);
      // Pre-check mic permission without hard-blocking accept when audio hardware is missing
      try {
        if (navigator?.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((t) => t.stop());
        }
      } catch (micErr) {
        const errName = micErr instanceof Error ? micErr.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          toast({
            title: 'Microphone permission blocked',
            description: 'Joining in listen-only mode. Allow mic access in browser settings to speak.',
          });
        }
      }

      const res = await voiceApi.acceptCall(callId);
      ringtone.stop();

      setState({
        kind: 'connecting',
        callId,
        roomName: res.call?.roomName || roomName,
        livekitUrl: res.livekitUrl,
        token: res.calleeToken,
        peerId: callerId,
        startedAt: res.call?.startedAt || startedAt,
        mode: res.call?.mode || mode,
        isGroup: Boolean(res.call?.conversationId),
        conversationId: res.call?.conversationId || undefined,
        hostId: res.call?.hostId || res.call?.callerId,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Call may have already ended';
      toast({
        variant: 'destructive',
        title: 'Could not accept call',
        description: message,
      });
      ringtone.stop();
      reset();
    } finally {
      setIsAccepting(false);
    }
  };

  const handleDecline = async () => {
    try {
      setIsDeclining(true);
      ringtone.stop();
      await voiceApi.rejectCall(callId, 'reject');
    } catch {
      // Best-effort
    } finally {
      reset();
    }
  };

  const displayName = caller?.name || caller?.username || 'Incoming Caller';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-background border shadow-2xl rounded-3xl p-4 text-center space-y-4 flex flex-col items-center">
        <CallIdentity name={displayName} user={caller} ringing video={mode === 'video'}
          status={mode === 'video' ? "Incoming · Video" : "Incoming · Voice"} time={`${ringSeconds}s`} />

        {/* Action Buttons */}
        <div className="flex items-center justify-center gap-6 pt-2 w-full">
          {/* Decline Button */}
          <div className="flex flex-col items-center gap-1.5">
            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="w-14 h-14 rounded-full shadow-md hover:scale-105 transition-transform"
              onClick={handleDecline}
              disabled={isDeclining || isAccepting}
              aria-label="Decline call"
              title="Decline call"
            >
              {isDeclining ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <PhoneOff className="w-6 h-6" />
              )}
            </Button>
            <span className="text-xs text-muted-foreground font-medium">Decline</span>
          </div>

          {/* Accept Button */}
          <div className="flex flex-col items-center gap-1.5">
            <Button
              type="button"
              variant="default"
              size="icon"
              className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-md hover:scale-105 transition-transform"
              onClick={handleAccept}
              disabled={isDeclining || isAccepting}
              aria-label="Accept call"
              title="Accept call"
            >
              {isAccepting ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <Phone className="w-6 h-6" />
              )}
            </Button>
            <span className="text-xs text-muted-foreground font-medium">Accept</span>
          </div>
        </div>
      </div>
    </div>
  );
}
