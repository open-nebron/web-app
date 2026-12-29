import { apiFetch } from './api';
import type { ConnectedSocialAccount, SocialConnectionProvider } from './types';

export const ZENUXS_CONNECT_BASE_URL =
  process.env.NEXT_PUBLIC_ZENUXS_AUTH_URL?.replace(/\/+$/, '') || 'https://api.auth.zenuxs.in';

export const SOCIAL_PROVIDER_META: Record<
  SocialConnectionProvider,
  {
    label: string;
    description: string;
    accent: string;
    countLabel: string;
  }
> = {
  spotify: {
    label: 'Spotify', description: 'Show the current song, artist and playback progress.',
    accent: '#1ed760', countLabel: 'followers',
  },
  steam: {
    label: 'Steam', description: 'Show your current game and session time. Steam game details must be public.',
    accent: '#a3a3a3', countLabel: 'friends',
  },
  youtube: {
    label: 'YouTube',
    description: 'Display your channel handle and subscriber count.',
    accent: '#ef4444',
    countLabel: 'subscribers',
  },
  github: {
    label: 'GitHub',
    description: 'Showcase your GitHub profile and follower count.',
    accent: '#a1a1aa',
    countLabel: 'followers',
  },
  x: {
    label: 'X',
    description: 'Link your X (Twitter) handle and followers.',
    accent: '#38bdf8',
    countLabel: 'followers',
  },
  linkedin: {
    label: 'LinkedIn',
    description: 'Verify your LinkedIn identity and connections.',
    accent: '#0a66c2',
    countLabel: 'connections',
  },
  facebook: {
    label: 'Facebook',
    description: 'Connect your Facebook profile badge.',
    accent: '#1877f2',
    countLabel: 'followers',
  },
};

export function formatSocialCount(count: number | null | undefined): string | null {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return null;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.floor(count));
}

export function buildZenuxsConnectUrl(
  provider: SocialConnectionProvider,
  redirectTo: string
): string {
  const url = new URL(`${ZENUXS_CONNECT_BASE_URL}/chatapp/connect/${provider}`);
  url.searchParams.set('redirect_to', redirectTo);
  return url.toString();
}

export const connectionsApi = {
  async listMine(): Promise<ConnectedSocialAccount[]> {
    const res = await apiFetch<{ connections: ConnectedSocialAccount[] }>('/api/core/me/connections');
    return res.connections ?? [];
  },

  async listByUser(userId: string): Promise<ConnectedSocialAccount[]> {
    const res = await apiFetch<{ connections: ConnectedSocialAccount[] }>(
      `/api/core/users/${encodeURIComponent(userId)}/connections`
    );
    return res.connections ?? [];
  },

  async verifyProof(proof: string): Promise<{
    connection: ConnectedSocialAccount;
    connections: ConnectedSocialAccount[];
  }> {
    return apiFetch('/api/core/me/connections/verify', {
      method: 'POST',
      body: JSON.stringify({ proof }),
    });
  },

  async disconnect(provider: SocialConnectionProvider): Promise<{
    ok: boolean;
    connections: ConnectedSocialAccount[];
  }> {
    return apiFetch(`/api/core/me/connections/${provider}`, {
      method: 'DELETE',
    });
  },
};
