'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useWsEvent } from '@/hooks/use-ws';
import { useCallStore } from './call-store';
import { ringtone } from './ringtone';
import { toast } from '@/components/ui/use-toast';

export function useCallEventHandlers() {
  const queryClient = useQueryClient();
  const {
    state,
    setState,
    setIncomingRingtonePlaying,
    setPeerDisconnected,
    reset,
  } = useCallStore();

  // 1. call.ringing (callee receives)
  useWsEvent('call.ringing', (payload: any) => {
    if (!payload?.callId || !payload?.callerId) return;

    // If already in a call, ignore / busy
    const currentState = useCallStore.getState().state;
    if (currentState.kind !== 'idle') return;

    setState({
      kind: 'incoming',
      callId: payload.callId,
      callerId: payload.callerId,
      roomName: payload.roomName || `call-${payload.callId}`,
      startedAt: payload.startedAt || new Date().toISOString(),
      mode: payload.mode || 'audio',
      isGroup: Boolean(payload.isGroup),
      conversationId: payload.conversationId,
    });

    ringtone.start();
    setIncomingRingtonePlaying(true);

    // Browser notification if tab is in background
    if (typeof document !== 'undefined' && document.hidden) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(
            payload.mode === 'video' ? 'Incoming video call' : 'Incoming voice call',
            {
              body: payload.isGroup ? 'Incoming group call on Nebron' : 'Incoming call on Nebron',
              icon: '/favicon.ico',
            }
          );
        } catch {
          // Ignore notification error
        }
      }
    }
  });

  // 2. call.dialing (caller receives immediately on call initiation)
  useWsEvent('call.dialing', (payload: any) => {
    if (!payload?.callId || !payload?.calleeId) return;
    const currentState = useCallStore.getState().state;
    if (currentState.kind === 'idle') {
      setState({
        kind: 'outgoing',
        callId: payload.callId,
        calleeId: payload.calleeId,
        roomName: payload.roomName || `call-${payload.callId}`,
        startedAt: payload.startedAt || new Date().toISOString(),
        mode: payload.mode || 'audio',
        isGroup: Boolean(payload.isGroup),
        conversationId: payload.conversationId,
      });
    }
  });

  // 3. call.accepted (caller receives when callee accepts)
  useWsEvent('call.accepted', (payload: any) => {
    if (!payload?.callId || !payload?.callerToken) return;
    ringtone.stop();
    setIncomingRingtonePlaying(false);

    const currentState = useCallStore.getState().state;
    // Group call hosts enter connecting/active immediately; do not replace their group call view.
    if (
      (currentState.kind === 'connecting' ||
        currentState.kind === 'active' ||
        currentState.kind === 'reconnecting') &&
      currentState.callId === payload.callId
    ) {
      return;
    }

    const peerId =
      currentState.kind === 'outgoing' ? currentState.calleeId : '';
    const startedAt =
      currentState.kind === 'outgoing'
        ? currentState.startedAt
        : new Date().toISOString();
    const mode =
      payload.mode || (currentState.kind === 'outgoing' ? currentState.mode : 'audio');
    const isGroup =
      typeof payload.isGroup === 'boolean'
        ? payload.isGroup
        : currentState.kind === 'outgoing'
          ? currentState.isGroup
          : false;
    const conversationId =
      payload.conversationId ??
      (currentState.kind === 'outgoing' ? currentState.conversationId : undefined);

    setState({
      kind: 'connecting',
      callId: payload.callId,
      roomName: payload.roomName,
      livekitUrl: payload.livekitUrl,
      token: payload.callerToken,
      peerId,
      startedAt,
      mode,
      isGroup,
      conversationId,
    });
  });

  // 4. call.connected (callee receives after accept)
  useWsEvent('call.connected', (payload: any) => {
    if (!payload?.callId || !payload?.calleeToken) return;
    ringtone.stop();
    setIncomingRingtonePlaying(false);

    const currentState = useCallStore.getState().state;
    if (
      (currentState.kind === 'connecting' ||
        currentState.kind === 'active' ||
        currentState.kind === 'reconnecting') &&
      currentState.callId === payload.callId
    ) {
      return;
    }

    const peerId =
      currentState.kind === 'incoming' ? currentState.callerId : '';
    const startedAt =
      currentState.kind === 'incoming'
        ? currentState.startedAt
        : new Date().toISOString();
    const mode =
      payload.mode || (currentState.kind === 'incoming' ? currentState.mode : 'audio');
    const isGroup =
      typeof payload.isGroup === 'boolean'
        ? payload.isGroup
        : currentState.kind === 'incoming'
          ? currentState.isGroup
          : false;
    const conversationId =
      payload.conversationId ??
      (currentState.kind === 'incoming' ? currentState.conversationId : undefined);

    setState({
      kind: 'connecting',
      callId: payload.callId,
      roomName: payload.roomName,
      livekitUrl: payload.livekitUrl,
      token: payload.calleeToken,
      peerId,
      startedAt,
      mode,
      isGroup,
      conversationId,
      hostId: currentState.kind === 'incoming' ? currentState.callerId : undefined,
    });
  });

  // 5. call.rejected (caller receives)
  useWsEvent('call.rejected', (payload: any) => {
    const currentState = useCallStore.getState().state;
    if (currentState.kind === 'idle') return;
    if (payload?.callId && 'callId' in currentState && currentState.callId !== payload.callId) {
      return;
    }
    ringtone.stop();
    setIncomingRingtonePlaying(false);
    toast({
      title: 'Call declined',
      description: 'The user declined the call.',
    });
    reset();
  });

  // 6. call.cancelled (callee receives when caller cancels before answer)
  useWsEvent('call.cancelled', (payload: any) => {
    const currentState = useCallStore.getState().state;
    if (currentState.kind === 'idle') return;
    if (payload?.callId && 'callId' in currentState && currentState.callId !== payload.callId) {
      return;
    }
    ringtone.stop();
    setIncomingRingtonePlaying(false);
    toast({
      title: 'Call cancelled',
      description: 'The caller cancelled the call.',
    });
    reset();
  });

  // 7. call.ended (both receive when either party hangs up or call ends)
  useWsEvent('call.ended', (payload: any) => {
    if (payload?.conversationId) {
      queryClient.invalidateQueries({ queryKey: ['active-group-call', payload.conversationId] });
      queryClient.invalidateQueries({ queryKey: ['messages', payload.conversationId] });
    }
    const currentState = useCallStore.getState().state;
    if (currentState.kind !== 'idle') {
      if (!payload?.callId || ('callId' in currentState && currentState.callId === payload.callId)) {
        ringtone.stop();
        setIncomingRingtonePlaying(false);
        toast({
          title: 'Call ended',
          description: payload?.reason ? `Reason: ${payload.reason}` : undefined,
        });
        reset();
      }
    }
  });

  // 8. call.missed (callee/caller receives when call timed out with no answer)
  useWsEvent('call.missed', (payload: any) => {
    const currentState = useCallStore.getState().state;
    if (currentState.kind === 'idle') return;
    if (payload?.callId && 'callId' in currentState && currentState.callId !== payload.callId) {
      return;
    }
    ringtone.stop();
    setIncomingRingtonePlaying(false);
    toast({
      title: 'Missed call',
      description: 'The call was not answered.',
    });
    reset();
  });

  // 8b. call.mode_changed (received when a participant switches audio <-> video/screen share)
  useWsEvent('call.mode_changed', (payload: any) => {
    if (!payload?.callId || (payload?.mode !== 'audio' && payload?.mode !== 'video')) return;
    const currentState = useCallStore.getState().state;
    if (
      (currentState.kind === 'connecting' ||
        currentState.kind === 'active' ||
        currentState.kind === 'reconnecting' ||
        currentState.kind === 'outgoing' ||
        currentState.kind === 'incoming') &&
      currentState.callId === payload.callId
    ) {
      setState({
        ...currentState,
        mode: payload.mode,
      });
    }
  });

  // 9. call.peer_disconnected (received when peer drops connection)
  useWsEvent('call.peer_disconnected', (payload: any) => {
    const currentState = useCallStore.getState().state;
    if (
      currentState.kind === 'active' ||
      currentState.kind === 'connecting' ||
      currentState.kind === 'reconnecting'
    ) {
      setPeerDisconnected(true);
    }
  });

  // 10. call.participant_joined (broadcast in group conversation)
  useWsEvent('call.participant_joined', (payload: unknown) => {
    const data = payload as { conversationId?: string } | undefined;
    if (data?.conversationId) {
      queryClient.invalidateQueries({ queryKey: ['active-group-call', data.conversationId] });
    }
  });

  // 11. call.participant_left (broadcast in group conversation)
  useWsEvent('call.participant_left', (payload: unknown) => {
    const data = payload as { conversationId?: string } | undefined;
    if (data?.conversationId) {
      queryClient.invalidateQueries({ queryKey: ['active-group-call', data.conversationId] });
    }
  });
}

