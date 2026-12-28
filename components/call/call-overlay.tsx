'use client';

import { FloatingCall } from './floating-call';
import React from 'react';
import { Maximize2, PhoneOff } from 'lucide-react';
import { useCallStore } from '@/lib/call-store';
import { voiceApi } from '@/lib/voice-api';
import { IncomingCallModal } from './incoming-call-modal';
import { OutgoingCallScreen } from './outgoing-call-screen';
import { ActiveCallScreen } from './active-call-screen';
import { GroupCallScreen } from './group-call-screen';

export function CallOverlay() {
  const state = useCallStore((s) => s.state);
  const minimized = useCallStore((s) => s.minimized);
  const setMinimized = useCallStore((s) => s.setMinimized);
  const reset = useCallStore((s) => s.reset);

  const inCall = state.kind === 'connecting' || state.kind === 'active' || state.kind === 'reconnecting';

  React.useEffect(() => {
    if (!inCall) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'You are currently in a call. Are you sure you want to leave?';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [inCall]);

  if (state.kind === 'idle') {
    return null;
  }

  if (state.kind === 'incoming') {
    return (
      <IncomingCallModal
        callId={state.callId}
        callerId={state.callerId}
        roomName={state.roomName}
        startedAt={state.startedAt}
        mode={state.mode || 'audio'}
      />
    );
  }

  if (state.kind === 'outgoing') {
    return (
      <OutgoingCallScreen
        callId={state.callId}
        calleeId={state.calleeId}
        roomName={state.roomName}
        startedAt={state.startedAt}
        mode={state.mode || 'audio'}
      />
    );
  }

  if (state.kind === 'connecting' || state.kind === 'active' || state.kind === 'reconnecting') {
    const handleHangUpMini = () => {
      if (state.isGroup) {
        void voiceApi.leaveGroupCall(state.callId).catch(() => undefined);
      } else {
        void voiceApi.endCall(state.callId).catch(() => undefined);
      }
      reset();
    };

    return (
      <>
        <div className={minimized ? 'hidden' : 'contents'}>
          {state.isGroup ? (
            <GroupCallScreen
              callId={state.callId}
              roomName={state.roomName}
              livekitUrl={state.livekitUrl}
              token={state.token}
              hostId={state.hostId}
              conversationId={state.conversationId}
              startedAt={state.startedAt}
              connectedAt={state.connectedAt}
              mode={state.mode || 'audio'}
            />
          ) : (
            <ActiveCallScreen
              callId={state.callId}
              roomName={state.roomName}
              livekitUrl={state.livekitUrl}
              token={state.token}
              peerId={state.peerId}
              startedAt={state.startedAt}
              connectedAt={state.connectedAt}
              mode={state.mode || 'audio'}
            />
          )}
        </div>

        {minimized && (
          <FloatingCall kind="call">
            <div className="flex items-center justify-between gap-3 px-4 pb-3">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <div className="min-w-0 pr-1">
                <p className="text-xs font-semibold leading-tight text-foreground">
                  {state.isGroup ? 'Group Call' : 'Active Call'}
                </p>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  {state.mode === 'video' ? 'Video' : 'Voice'} ·{' '}
                  {state.kind === 'active'
                    ? 'Connected'
                    : state.kind === 'connecting'
                      ? 'Connecting'
                      : 'Reconnecting'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMinimized(false)}
                title="Expand call"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-secondary hover:bg-secondary/80 text-foreground transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleHangUpMini}
                title="End call"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-destructive hover:bg-destructive/90 text-destructive-foreground transition-colors"
              >
                <PhoneOff className="h-3.5 w-3.5" />
              </button>
            </div>
          </FloatingCall>
        )}
      </>
    );
  }

  return null;
}
