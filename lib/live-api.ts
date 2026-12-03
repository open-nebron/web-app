import { ApiError, apiFetch } from './api';
import { normalizeStorageUrl } from './utils';

export type LiveStreamCategory = 'gaming' | 'music' | 'talk' | 'education' | 'other';
export type LiveStreamAudience = 'everyone' | 'followers';
export type LiveStreamStatus = 'scheduled' | 'live' | 'ended';
export type LiveStreamIngestType = 'rtmp' | 'whip';
export type LiveStreamEndReason = 'host_ended' | 'livekit_closed' | 'max_duration' | 'error';

export interface LiveRecentViewerSummary {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface LiveStreamSummaryStats {
  durationSeconds: number;
  peakViewerCount: number;
  chatMessagesCount: number;
  newFollowersCount: number;
  heartsCount: number;
  topSupporter: (LiveRecentViewerSummary & { hearts: number }) | null;
}

export interface LiveHostSummary {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
  isPrivate: boolean;
}

export interface LiveStreamDTO {
  id: string;
  hostId: string;
  title: string;
  category: LiveStreamCategory;
  audience?: LiveStreamAudience;
  thumbnailUrl?: string | null;
  roomName: string;
  status: LiveStreamStatus;
  ingestType: LiveStreamIngestType;
  startedAt: string | null;
  endedAt: string | null;
  viewerCount: number;
  peakViewerCount: number;
  durationSeconds: number;
  endedBy: string | null;
  endReason: LiveStreamEndReason | null;
  createdAt: string;
  host: LiveHostSummary | null;
  isFollowingHost?: boolean;
  isMutedInChat?: boolean;
  ingressConnected?: boolean;
  recentViewers?: LiveRecentViewerSummary[];
  summary?: LiveStreamSummaryStats;
  rtmpUrl?: string;
  streamKey?: string;
  whipUrl?: string;
}

export interface LiveChatMessageDTO {
  id: string;
  streamId: string;
  userId: string;
  body: string;
  createdAt: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

export interface CreateLiveStreamResponse {
  id: string;
  roomName: string;
  ingestType: LiveStreamIngestType;
  rtmpUrl?: string;
  streamKey?: string;
  whipUrl?: string;
  token?: string;
  livekitUrl?: string;
}

export interface WatchTokenResponse {
  token: string;
  roomName: string;
  viewerCount: number;
  livekitUrl: string;
}

export class StreamFullError extends Error {
  constructor(message: string = 'Stream full') {
    super(message);
    this.name = 'StreamFullError';
  }
}

export class StreamEndedError extends Error {
  constructor(message: string = 'Stream ended') {
    super(message);
    this.name = 'StreamEndedError';
  }
}

function normalizeHost(host: LiveHostSummary | null): LiveHostSummary | null {
  if (!host) return null;
  return {
    ...host,
    avatarUrl: host.avatarUrl ? normalizeStorageUrl(host.avatarUrl) : null,
  };
}

function normalizeStream(s: LiveStreamDTO): LiveStreamDTO {
  return {
    ...s,
    host: normalizeHost(s.host),
    recentViewers: s.recentViewers?.map((rv) => ({
      ...rv,
      avatarUrl: rv.avatarUrl ? normalizeStorageUrl(rv.avatarUrl) : null,
    })),
    summary: s.summary
      ? {
          ...s.summary,
          topSupporter: s.summary.topSupporter
            ? {
                ...s.summary.topSupporter,
                avatarUrl: s.summary.topSupporter.avatarUrl
                  ? normalizeStorageUrl(s.summary.topSupporter.avatarUrl)
                  : null,
              }
            : null,
        }
      : undefined,
  };
}

export function formatCompactViewerCount(count: number): string {
  const safe = Math.max(0, Math.floor(count || 0));
  if (safe < 1000) return String(safe);
  if (safe < 10_000) {
    const val = (safe / 1000).toFixed(1).replace(/\.0$/, '');
    return `${val}K`;
  }
  if (safe < 1_000_000) {
    return `${Math.round(safe / 1000)}K`;
  }
  const m = (safe / 1_000_000).toFixed(1).replace(/\.0$/, '');
  return `${m}M`;
}

export function resolveLivekitPublicUrl(serverUrl?: string | null): string {
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port } = window.location;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      const wsProto = protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${hostname}${port ? `:${port}` : ''}`;
    }
  }
  return serverUrl || process.env.NEXT_PUBLIC_LIVEKIT_URL || 'ws://localhost:7880';
}

export type WhipBroadcastHandle = (() => void) & {
  replaceVideoTrack?: (track: MediaStreamTrack | null) => Promise<void>;
};

export async function connectWhipBroadcast(
  whipUrl: string,
  stream: MediaStream,
  bearerToken?: string
): Promise<WhipBroadcastHandle> {
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  });

  for (const track of stream.getTracks()) {
    pc.addTrack(track, stream);
  }

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const res = await fetch(whipUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/sdp',
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    body: offer.sdp || '',
  });

  if (!res.ok) {
    pc.close();
    throw new Error(`WHIP ingest rejected (${res.status})`);
  }

  const answerSdp = await res.text();
  await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

  const resourceLocation = res.headers.get('location');
  const disconnect: WhipBroadcastHandle = () => {
    try {
      pc.close();
    } catch {
      // Ignore close error
    }
    if (resourceLocation) {
      fetch(resourceLocation, { method: 'DELETE' }).catch(() => {});
    }
  };
  disconnect.replaceVideoTrack = async (track: MediaStreamTrack | null) => {
    const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (videoSender) {
      await videoSender.replaceTrack(track).catch(() => {});
    }
  };
  return disconnect;
}

export const liveApi = {
  async createStream(input: {
    title: string;
    category: LiveStreamCategory;
    ingestType: LiveStreamIngestType;
    audience?: LiveStreamAudience;
    thumbnailUrl?: string | null;
  }): Promise<CreateLiveStreamResponse> {
    return apiFetch<CreateLiveStreamResponse>('/api/core/live/streams', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async goLive(
    streamId: string,
    options?: { notifyFollowers?: boolean; testNotification?: boolean }
  ): Promise<void> {
    await apiFetch<void>(`/api/core/live/streams/${encodeURIComponent(streamId)}/go-live`, {
      method: 'POST',
      body: JSON.stringify(options ?? {}),
    });
  },

  async endStream(streamId: string, reason?: LiveStreamEndReason): Promise<void> {
    await apiFetch<void>(`/api/core/live/streams/${encodeURIComponent(streamId)}/end`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
  },

  async listStreams(params?: {
    status?: 'live' | 'ended' | 'all';
    category?: LiveStreamCategory;
    limit?: number;
  }): Promise<LiveStreamDTO[]> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.category) qs.set('category', params.category);
    if (params?.limit) qs.set('limit', String(params.limit));
    const qStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiFetch<{ streams: LiveStreamDTO[] }>(`/api/core/live/streams${qStr}`);
    return (res.streams || []).map(normalizeStream);
  },

  async getStream(streamId: string): Promise<LiveStreamDTO> {
    const res = await apiFetch<{ stream: LiveStreamDTO }>(
      `/api/core/live/streams/${encodeURIComponent(streamId)}`
    );
    return normalizeStream(res.stream);
  },

  async getWatchToken(streamId: string): Promise<WatchTokenResponse> {
    try {
      return await apiFetch<WatchTokenResponse>(
        `/api/core/live/streams/${encodeURIComponent(streamId)}/watch-token`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) throw new StreamFullError('Stream full');
        if (err.status === 410) throw new StreamEndedError('Stream ended');
      }
      throw err;
    }
  },

  async postChat(streamId: string, body: string): Promise<LiveChatMessageDTO> {
    const res = await apiFetch<{ message: LiveChatMessageDTO }>(
      `/api/core/live/streams/${encodeURIComponent(streamId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    );
    return {
      ...res.message,
      avatarUrl: res.message.avatarUrl ? normalizeStorageUrl(res.message.avatarUrl) : null,
    };
  },

  async listChat(
    streamId: string,
    params?: { before?: string; limit?: number }
  ): Promise<{ messages: LiveChatMessageDTO[]; hasMore: boolean }> {
    const qs = new URLSearchParams();
    if (params?.before) qs.set('before', params.before);
    if (params?.limit) qs.set('limit', String(params.limit));
    const qStr = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiFetch<{ messages: LiveChatMessageDTO[]; hasMore: boolean }>(
      `/api/core/live/streams/${encodeURIComponent(streamId)}/chat${qStr}`
    );
    return {
      messages: (res.messages || []).map((m) => ({
        ...m,
        avatarUrl: m.avatarUrl ? normalizeStorageUrl(m.avatarUrl) : null,
      })),
      hasMore: Boolean(res.hasMore),
    };
  },

  async listUserStreams(userId: string, limit = 20): Promise<LiveStreamDTO[]> {
    const res = await apiFetch<{ streams: LiveStreamDTO[] }>(
      `/api/core/users/${encodeURIComponent(userId)}/live-streams?limit=${limit}`
    );
    return (res.streams || []).map(normalizeStream);
  },
};
