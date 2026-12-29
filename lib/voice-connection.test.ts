import { afterEach, expect, it, vi } from 'vitest';
import { voiceConnection } from './voice-connection';
import { useAuthStore } from './auth-store';
import { preferredMute, saveMute } from './voice-preferences';

afterEach(() => {
  useAuthStore.getState().clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shares a pending connection across page remounts and closes on leave', async () => {
  vi.useFakeTimers();
  const disconnect = vi.fn(async () => {});
  const connect = vi.fn(async () => {});
  const owner = voiceConnection(() => ({ disconnect }));
  const a = owner.acquire('session', 'token', connect);
  a.release();
  const b = owner.acquire('session', 'token', connect);
  expect(b.room).toBe(a.room);
  await b.ready;
  vi.advanceTimersByTime(3000);
  expect(connect).toHaveBeenCalledTimes(1);
  expect(disconnect).not.toHaveBeenCalled();
  owner.close();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it('replaces a room for a new join and expires an abandoned host', () => {
  vi.useFakeTimers();
  const disconnect = vi.fn(async () => {});
  const owner = voiceConnection(() => ({ disconnect }));
  const a = owner.acquire('a', 'first', async () => {});
  const b = owner.acquire('b', 'second', async () => {});
  expect(a.room).not.toBe(b.room);
  expect(disconnect).toHaveBeenCalledTimes(1);
  b.release();
  vi.advanceTimersByTime(2000);
  expect(disconnect).toHaveBeenCalledTimes(2);
});

it('keeps manual mute choices separate by user and call type', () => {
  const prefs = new Map();
  vi.stubGlobal('localStorage', { getItem: prefs.get.bind(prefs), setItem: prefs.set.bind(prefs) });
  const login = (userId: string) => useAuthStore.getState().setUser({ userId, email: '' });
  login('first');
  saveMute('space', true);
  expect(preferredMute('space')).toBe(true);
  expect(preferredMute('call')).toBe(false);
  login('second');
  expect(preferredMute('space')).toBe(false);
  login('first');
  saveMute('space', false);
  expect(preferredMute('space')).toBe(false);
});
