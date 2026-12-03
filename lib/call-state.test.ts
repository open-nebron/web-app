import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useCallStore } from './call-store';
import { voiceApi, normalizeCallRecord } from './voice-api';
import * as apiModule from './api';
import type { CallState } from './call-types';

describe('Call State Machine (useCallStore)', () => {
  beforeEach(() => {
    useCallStore.getState().reset();
  });

  // 1. Calling reset() from any state -> idle
  it('calling reset() from any state returns to idle', () => {
    const store = useCallStore.getState();

    // Set to outgoing
    store.setState({
      kind: 'outgoing',
      callId: 'call-1',
      calleeId: 'user-2',
      roomName: 'room-1',
      startedAt: '2026-11-24T12:00:00Z',
    });
    expect(useCallStore.getState().state.kind).toBe('outgoing');

    // Reset
    useCallStore.getState().reset();
    expect(useCallStore.getState().state.kind).toBe('idle');

    // Set to active
    useCallStore.getState().setState({
      kind: 'active',
      callId: 'call-2',
      roomName: 'room-2',
      livekitUrl: 'ws://localhost:7880',
      token: 'tok',
      peerId: 'user-3',
      startedAt: '2026-11-24T12:00:00Z',
      connectedAt: '2026-11-24T12:00:05Z',
    });
    useCallStore.getState().setMuted(true);
    useCallStore.getState().setDeafened(true);

    expect(useCallStore.getState().isMuted).toBe(true);
    expect(useCallStore.getState().isDeafened).toBe(true);

    useCallStore.getState().reset();
    const finalState = useCallStore.getState();
    expect(finalState.state.kind).toBe('idle');
    expect(finalState.isMuted).toBe(false);
    expect(finalState.isDeafened).toBe(false);
  });

  // 2. Transitions: idle -> incoming -> connecting -> active -> ended -> idle
  it('transitions sequentially through idle -> incoming -> connecting -> active -> ended -> idle', () => {
    const store = useCallStore.getState();
    expect(store.state.kind).toBe('idle');

    // Transition to incoming
    store.setState({
      kind: 'incoming',
      callId: 'call-123',
      callerId: 'user-alice',
      roomName: 'room-123',
      startedAt: '2026-11-24T12:00:00Z',
    });
    expect(useCallStore.getState().state.kind).toBe('incoming');

    // Transition to connecting
    store.setState({
      kind: 'connecting',
      callId: 'call-123',
      roomName: 'room-123',
      livekitUrl: 'ws://localhost:7880',
      token: 'token-abc',
      peerId: 'user-alice',
      startedAt: '2026-11-24T12:00:00Z',
    });
    expect(useCallStore.getState().state.kind).toBe('connecting');

    // Transition to active
    const connectedAt = '2026-11-24T12:00:02Z';
    store.setState({
      kind: 'active',
      callId: 'call-123',
      roomName: 'room-123',
      livekitUrl: 'ws://localhost:7880',
      token: 'token-abc',
      peerId: 'user-alice',
      startedAt: '2026-11-24T12:00:00Z',
      connectedAt,
    });
    expect(useCallStore.getState().state.kind).toBe('active');

    // Transition to ended
    store.setState({
      kind: 'ended',
      callId: 'call-123',
      reason: 'call_ended',
      duration: 45,
    });
    expect(useCallStore.getState().state.kind).toBe('ended');

    // Reset to idle
    store.reset();
    expect(useCallStore.getState().state.kind).toBe('idle');
  });

  // 3. Reconnect preserves connectedAt timestamp
  it('reconnect transition preserves connectedAt timestamp', () => {
    const store = useCallStore.getState();
    const connectedAt = '2026-11-24T12:00:10.000Z';

    // Active state
    store.setState({
      kind: 'active',
      callId: 'call-456',
      roomName: 'room-456',
      livekitUrl: 'ws://localhost:7880',
      token: 'token-old',
      peerId: 'user-bob',
      startedAt: '2026-11-24T12:00:00.000Z',
      connectedAt,
    });

    const activeState = useCallStore.getState().state;
    expect(activeState.kind).toBe('active');

    // Network drops: transition to reconnecting
    if (activeState.kind === 'active') {
      store.setState({
        ...activeState,
        kind: 'reconnecting',
      });
    }

    const reconnectingState = useCallStore.getState().state;
    expect(reconnectingState.kind).toBe('reconnecting');
    if (reconnectingState.kind === 'reconnecting') {
      expect(reconnectingState.connectedAt).toBe(connectedAt);
    }

    // Reconnected: transition back to active
    if (reconnectingState.kind === 'reconnecting') {
      store.setState({
        ...reconnectingState,
        kind: 'active',
      });
    }

    const restoredState = useCallStore.getState().state;
    expect(restoredState.kind).toBe('active');
    if (restoredState.kind === 'active') {
      expect(restoredState.connectedAt).toBe(connectedAt);
    }
  });

  // 4. Video call preserves mode='video' across transitions
  it('video call preserves mode="video" across outgoing, connecting, active, and reconnecting', () => {
    const store = useCallStore.getState();

    // Outgoing video call
    store.setState({
      kind: 'outgoing',
      callId: 'call-video-1',
      calleeId: 'user-bob',
      roomName: 'room-video-1',
      startedAt: '2026-11-24T12:00:00Z',
      mode: 'video',
    });

    const outgoingState = useCallStore.getState().state;
    expect(outgoingState.kind).toBe('outgoing');
    if (outgoingState.kind === 'outgoing') {
      expect(outgoingState.mode).toBe('video');
    }

    // Callee accepts -> connecting with mode='video'
    store.setState({
      kind: 'connecting',
      callId: 'call-video-1',
      roomName: 'room-video-1',
      livekitUrl: 'ws://localhost:7880',
      token: 'jwt-video',
      peerId: 'user-bob',
      startedAt: '2026-11-24T12:00:00Z',
      mode: 'video',
    });

    const connectingState = useCallStore.getState().state;
    expect(connectingState.kind).toBe('connecting');
    if (connectingState.kind === 'connecting') {
      expect(connectingState.mode).toBe('video');
    }

    // Room connects -> active with mode='video'
    store.setState({
      kind: 'active',
      callId: 'call-video-1',
      roomName: 'room-video-1',
      livekitUrl: 'ws://localhost:7880',
      token: 'jwt-video',
      peerId: 'user-bob',
      startedAt: '2026-11-24T12:00:00Z',
      connectedAt: '2026-11-24T12:00:03Z',
      mode: 'video',
    });

    const activeState = useCallStore.getState().state;
    expect(activeState.kind).toBe('active');
    if (activeState.kind === 'active') {
      expect(activeState.mode).toBe('video');

      // Reconnecting preserves mode='video'
      store.setState({
        ...activeState,
        kind: 'reconnecting',
      });
    }

    const reconnectingState = useCallStore.getState().state;
    expect(reconnectingState.kind).toBe('reconnecting');
    if (reconnectingState.kind === 'reconnecting') {
      expect(reconnectingState.mode).toBe('video');
    }
  });

  // 5. Incoming video call preserves mode='video'
  it('incoming video call preserves mode="video"', () => {
    const store = useCallStore.getState();

    store.setState({
      kind: 'incoming',
      callId: 'call-video-2',
      callerId: 'user-charlie',
      roomName: 'room-video-2',
      startedAt: '2026-11-24T12:00:00Z',
      mode: 'video',
    });

    const incomingState = useCallStore.getState().state;
    expect(incomingState.kind).toBe('incoming');
    if (incomingState.kind === 'incoming') {
      expect(incomingState.mode).toBe('video');
    }
  });

  // 6. Group call initialization and state preservation
  it('manages group call state with isGroup flag and conversationId', () => {
    const store = useCallStore.getState();

    store.setState({
      kind: 'connecting',
      callId: 'call-grp-1',
      roomName: 'room-grp-1',
      livekitUrl: 'ws://localhost:7880',
      token: 'jwt-grp',
      peerId: 'host-1',
      startedAt: '2026-11-24T12:00:00Z',
      mode: 'audio',
      isGroup: true,
      conversationId: 'conv-grp-1',
      hostId: 'host-1',
      participants: ['host-1'],
    });

    const connState = useCallStore.getState().state;
    expect(connState.kind).toBe('connecting');
    if (connState.kind === 'connecting') {
      expect(connState.isGroup).toBe(true);
      expect(connState.conversationId).toBe('conv-grp-1');
      expect(connState.hostId).toBe('host-1');
      expect(connState.participants).toEqual(['host-1']);

      // Move to active
      store.setState({
        ...connState,
        kind: 'active',
        connectedAt: '2026-11-24T12:00:04Z',
        participants: ['host-1', 'user-2', 'user-3'],
      });
    }

    const activeState = useCallStore.getState().state;
    expect(activeState.kind).toBe('active');
    if (activeState.kind === 'active') {
      expect(activeState.isGroup).toBe(true);
      expect(activeState.conversationId).toBe('conv-grp-1');
      expect(activeState.hostId).toBe('host-1');
      expect(activeState.participants).toHaveLength(3);
    }
  });

  it('normalizes flat POST /calls response from voice-service into { call } with startedAt', async () => {
    vi.restoreAllMocks();
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({
      id: 'call-flat-1',
      callerId: 'caller-1',
      calleeId: 'callee-1',
      state: 'ringing',
      roomName: 'call-flat-1',
      createdAt: '2026-12-03T12:00:00.000Z',
      mode: 'video',
    });

    const res = await voiceApi.startCall('callee-1', 'video');
    expect(spy).toHaveBeenCalledWith('/api/voice/calls', {
      method: 'POST',
      body: JSON.stringify({ calleeId: 'callee-1', mode: 'video' }),
    });
    expect(res.call.id).toBe('call-flat-1');
    expect(res.call.roomName).toBe('call-flat-1');
    expect(res.call.startedAt).toBe('2026-12-03T12:00:00.000Z');
    expect(res.call.mode).toBe('video');
  });

  it('normalizes createdAt to startedAt and calls updateCallMode endpoint', async () => {
    vi.restoreAllMocks();
    const normalized = normalizeCallRecord({
      id: 'c1',
      createdAt: '2026-12-03T12:30:00.000Z',
    });
    expect(normalized.startedAt).toBe('2026-12-03T12:30:00.000Z');

    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({
      call: { id: 'c1', mode: 'video', createdAt: '2026-12-03T12:30:00.000Z' },
      token: 'tok-v',
      livekitUrl: 'ws://localhost:7880',
      roomName: 'c1',
    });
    const res = await voiceApi.updateCallMode('c1', 'video');
    expect(spy).toHaveBeenCalledWith('/api/voice/calls/c1/mode', {
      method: 'POST',
      body: JSON.stringify({ mode: 'video' }),
    });
    expect(res.call.mode).toBe('video');
    expect(res.call.startedAt).toBe('2026-12-03T12:30:00.000Z');
  });
});
