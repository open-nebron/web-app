import { expect, it } from 'vitest';
import { timing, clock, type TrackActivity } from './live-activity';

const song: TrackActivity = {
  kind: 'spotify', id: 'track', title: 'Title', artist: 'Artist',
  sampledAt: 20000, progressMs: 35000, durationMs: 90000,
};
it('uses the provider sample and advances both timers, including after seeking', () => {
  expect(timing(song, 30000)).toEqual({ elapsed: 45000, left: 45000, percent: 50 });
  expect(timing({ ...song, sampledAt: 30000, progressMs: 3000 }, 31000)?.elapsed).toBe(4000);
  expect(clock(3661000)).toBe('1:01:01');
  expect(clock(35000)).toBe('0:35');
  expect(clock(-100)).toBe('0:00');
});
it('drops ended, stale and expired activity', () => {
  expect(timing({ ...song, progressMs: 89000 }, 21000)).toBeNull();
  expect(timing(song, 66000)).toBeNull();
  expect(timing({ kind: 'desktop', title: 'test', startedAt: 0, expiresAt: 20 }, 21)).toBeNull();
  expect(timing({ kind: 'steam', title: 'test', startedAt: 1, sampledAt: 1000 }, 90000)?.elapsed).toBe(89999);
});
