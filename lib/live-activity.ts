export type ActivityProvider = 'spotify' | 'steam';
export type TrackActivity = {
  kind: 'spotify' | 'zenuxs'; id: string; artist: string; title: string; artwork?: string;
  durationMs: number; progressMs: number; sampledAt: number;
};
export type GameActivity = {
  kind: 'steam' | 'desktop'; title: string; startedAt: number; id?: string;
  expiresAt?: number; sampledAt?: number;
};
export type Activity = TrackActivity | GameActivity;
export type ActivityResponse = {
  items: Activity[]; enabled?: ActivityProvider[]; errors?: ActivityProvider[]; detected?: DetectedGame;
};

export function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return (h ? h + ':' + pad(m) : String(m)) + ':' + pad(seconds % 60);
}

export function timing(item: Activity, now: number) {
  if ('startedAt' in item) {
    const cutoff = item.expiresAt ?? ((item.sampledAt ?? 0) + 90000);
    return now >= cutoff ? null : { elapsed: now - item.startedAt, left: 0, percent: 0 };
  }
  const delta = Math.max(0, now - item.sampledAt);
  const elapsed = item.progressMs + delta;
  if (delta > (item.kind === "zenuxs" ? 75000 : 45000) || elapsed >= item.durationMs) return null;
  return { elapsed, left: item.durationMs - elapsed, percent: elapsed * 100 / item.durationMs };
}

export type DetectedGame = { title: string; steamId?: string };
export type Audience = {
  audience: 'everyone' | 'followers' | 'following' | 'mutuals' | 'selected' | 'nobody';
  allow: string[];
  exclude: string[];
};
export type ActivityPrivacy = {
  paused: boolean;
  games: Audience;
  music: Audience;
  showNewGames: boolean;
  rules: (DetectedGame & { show: boolean })[];
};
export type PrivacyResponse = {
  settings: ActivityPrivacy;
  desktopGames: { id: string; title: string }[];
  people: { userId: string; username: string }[];
};

const normalized = (s: string) => s.trim().normalize('NFKC').toLowerCase();
export function sameGame(a: DetectedGame, b: DetectedGame) {
  return Boolean(a.steamId && a.steamId === b.steamId) || normalized(a.title) === normalized(b.title);
}

export function gameVisible(settings: ActivityPrivacy, game: DetectedGame) {
  const matches = settings.rules.filter(rule => sameGame(rule, game));
  return matches.length ? matches.every(rule => rule.show) : settings.showNewGames;
}

export function updateRules(settings: ActivityPrivacy, game: DetectedGame, show?: boolean) {
  const rules = settings.rules.filter(rule => !sameGame(game, rule));
  const steamId = game.steamId ?? settings.rules.find(rule => sameGame(rule, game))?.steamId;
  if (show !== undefined) rules.push({ title: game.title, steamId, show });
  return rules;
}
