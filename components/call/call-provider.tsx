'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useCallEventHandlers } from '@/lib/call-events';
import { useCallStore } from '@/lib/call-store';
import { voiceApi } from '@/lib/voice-api';
import { useAuthStore } from '@/lib/auth-store';
import { ringtone } from '@/lib/ringtone';

const CallOverlay = dynamic(
  () => import('./call-overlay').then((m) => m.CallOverlay),
  { ssr: false }
);

export function CallProvider({ children }: { children: React.ReactNode }) {
  const callKind = useCallStore((s) => s.state.kind);
  const currentUserId = useAuthStore((s) => s.user?.userId);
  useCallEventHandlers();

  // App crash / refresh recovery
  useEffect(() => {
    let isMounted = true;
    if (!currentUserId) return;

    async function recoverCall() {
      if (!currentUserId) return;

      try {
        const res = await voiceApi.getActiveCall();
        if (!isMounted || !res?.call) return;

        const active = res.call;
        const currentCallState = useCallStore.getState().state;
        if (currentCallState.kind !== 'idle') return;

        if (active.state === 'ringing') {
          if (active.calleeId === currentUserId) {
            useCallStore.getState().setState({
              kind: 'incoming',
              callId: active.id,
              callerId: active.callerId,
              roomName: active.roomName,
              startedAt: active.startedAt,
              mode: active.mode || 'audio',
              isGroup: Boolean(active.conversationId),
              conversationId: active.conversationId || undefined,
            });
            ringtone.start();
            useCallStore.getState().setIncomingRingtonePlaying(true);
          } else if (active.callerId === currentUserId) {
            useCallStore.getState().setState({
              kind: 'outgoing',
              callId: active.id,
              calleeId: active.calleeId,
              roomName: active.roomName,
              startedAt: active.startedAt,
              mode: active.mode || 'audio',
              isGroup: Boolean(active.conversationId),
              conversationId: active.conversationId || undefined,
            });
          }
        } else if (active.state === 'accepted') {
          const isGroup = Boolean(active.conversationId);
          const isCaller = active.callerId === currentUserId;
          const peerId = isCaller ? (active.calleeId || active.hostId || '') : (active.callerId || active.hostId || '');
          const tokens = await voiceApi.refreshTokens(active.id);
          if (!isMounted) return;

          useCallStore.getState().setState({
            kind: 'connecting',
            callId: active.id,
            roomName: tokens.roomName || active.roomName,
            livekitUrl: tokens.livekitUrl,
            token: tokens.token,
            peerId,
            startedAt: active.startedAt,
            connectedAt: active.acceptedAt || new Date().toISOString(),
            mode: active.mode || 'audio',
            isGroup,
            conversationId: active.conversationId || undefined,
            hostId: active.hostId || active.callerId,
            participants: active.participants,
          });
        }
      } catch {
        // No active call or network error
      }
    }

    recoverCall();

    return () => {
      isMounted = false;
    };
  }, [currentUserId]);

  return (
    <>
      {children}
      {callKind !== 'idle' && <CallOverlay />}
    </>
  );
}
