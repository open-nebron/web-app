import { apiFetch } from './api';
import type {
  CallMode,
  CallRecord,
  StartCallResponse,
  StartGroupCallResponse,
  JoinGroupCallResponse,
  AcceptCallResponse,
  RefreshTokenResponse,
} from './call-types';

type RawCallRecord = Partial<CallRecord> & { createdAt?: string };

export function normalizeCallRecord(raw: RawCallRecord): CallRecord {
  return {
    ...(raw as CallRecord),
    startedAt: raw.startedAt || raw.createdAt || new Date().toISOString(),
  };
}

export const voiceApi = {
  async startCall(calleeId: string, mode: CallMode = 'audio'): Promise<StartCallResponse> {
    const res = await apiFetch<any>('/api/voice/calls', {
      method: 'POST',
      body: JSON.stringify({ calleeId, mode }),
    });
    const rawCall = res?.call ? res.call : res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async startGroupCall(
    conversationId: string,
    firstInviteeId?: string,
    mode: CallMode = 'audio'
  ): Promise<StartGroupCallResponse> {
    const res = await apiFetch<StartGroupCallResponse>(
      `/api/voice/conversations/${conversationId}/calls`,
      {
        method: 'POST',
        body: JSON.stringify({ firstInviteeId, mode }),
      }
    );
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
  },

  async joinGroupCall(callId: string): Promise<JoinGroupCallResponse> {
    const res = await apiFetch<JoinGroupCallResponse>(`/api/voice/calls/${callId}/join`, {
      method: 'POST',
    });
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
  },

  async leaveGroupCall(callId: string): Promise<{ ok: boolean; remainingCount: number }> {
    return apiFetch<{ ok: boolean; remainingCount: number }>(`/api/voice/calls/${callId}/leave`, {
      method: 'POST',
    });
  },

  async endGroupCall(callId: string): Promise<{ call: CallRecord }> {
    const res = await apiFetch<any>(`/api/voice/calls/${callId}`, {
      method: 'DELETE',
    });
    const rawCall = res?.call ? res.call : res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async getConversationCall(
    conversationId: string,
    state?: string
  ): Promise<{ call: CallRecord } | null> {
    const query = new URLSearchParams();
    query.set('conversationId', conversationId);
    if (state) query.set('state', state);
    const res = await apiFetch<any>(`/api/voice/calls?${query.toString()}`);
    if (!res) return null;
    if (res.call) return { call: normalizeCallRecord(res.call) };
    if (res.id) return { call: normalizeCallRecord(res) };
    return null;
  },

  async acceptCall(callId: string): Promise<AcceptCallResponse> {
    const res = await apiFetch<AcceptCallResponse>(`/api/voice/calls/${callId}/accept`, {
      method: 'POST',
    });
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
  },

  async rejectCall(callId: string, reason = 'reject'): Promise<{ call: CallRecord }> {
    const res = await apiFetch<any>(`/api/voice/calls/${callId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    const rawCall = res?.call ? res.call : res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async endCall(callId: string): Promise<{ call: CallRecord }> {
    const res = await apiFetch<any>(`/api/voice/calls/${callId}/end`, {
      method: 'POST',
    });
    const rawCall = res?.call ? res.call : res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async getCall(callId: string): Promise<{ call: CallRecord }> {
    const res = await apiFetch<any>(`/api/voice/calls/${callId}`);
    const rawCall = res?.call ? res.call : res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async getActiveCall(): Promise<{ call: CallRecord } | null> {
    const res = await apiFetch<any>('/api/voice/calls/active');
    if (!res) return null;
    const rawCall = res?.call ? res.call : res;
    return rawCall?.id ? { call: normalizeCallRecord(rawCall) } : null;
  },

  async getCallHistory(params: {
    before?: string;
    limit?: number;
  } = {}): Promise<{ data: CallRecord[]; hasMore: boolean }> {
    const query = new URLSearchParams();
    if (params.before) query.set('before', params.before);
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    const url = `/api/voice/calls${qs ? `?${qs}` : ''}`;
    const res = await apiFetch<{ calls?: RawCallRecord[]; data?: RawCallRecord[]; nextCursor?: string }>(url);
    const list = (res?.calls || res?.data || []).map(normalizeCallRecord);
    return {
      data: list,
      hasMore: Boolean(res?.nextCursor),
    };
  },

  async refreshTokens(callId: string): Promise<RefreshTokenResponse> {
    return apiFetch<RefreshTokenResponse>(`/api/voice/calls/${callId}/tokens`, {
      method: 'POST',
    });
  },

  async updateCallMode(
    callId: string,
    mode: CallMode
  ): Promise<RefreshTokenResponse & { call: CallRecord }> {
    const res = await apiFetch<RefreshTokenResponse & { call: RawCallRecord }>(
      `/api/voice/calls/${callId}/mode`,
      {
        method: 'POST',
        body: JSON.stringify({ mode }),
      }
    );
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
  },
};
