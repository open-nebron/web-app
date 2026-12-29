import { expect, it } from 'vitest';
import { gameVisible, updateRules, type ActivityPrivacy, timing, clock, type TrackActivity } from './live-activity';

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

it('applies defaults, per-game choices and resets across Steam and desktop', () => {
  const policy = { audience: 'mutuals' as const, allow: [], exclude: [] };
  const settings: ActivityPrivacy = { paused: false, games: policy, music: policy, showNewGames: false, rules: [] };
  const game = { title: 'Example', steamId: '123' };
  expect(gameVisible(settings, game)).toBe(false);
  settings.rules = updateRules(settings, game, true);
  expect(gameVisible(settings, { title: 'EXAMPLE' })).toBe(true);
  settings.rules = updateRules(settings, { title: 'example' }, false);
  settings.showNewGames = true;
  expect(gameVisible(settings, { ...game, title: 'Renamed' })).toBe(false);
  settings.rules = updateRules(settings, game);
  expect(gameVisible(settings, game)).toBe(true);
  expect(settings.rules).toEqual([]);
});
