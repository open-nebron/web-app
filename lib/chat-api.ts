import { apiFetch, ApiError } from '@/lib/api';
import { toast } from '@/components/ui/use-toast';
import type {
  Conversation,
  ChatMessage,
  ConversationMember,
  ConversationInvite,
  PublicUser,
  UserRelationship,
  MuteState,
  BlockedUser,
} from './chat-types';

export interface ListConversationsParams {
  kind?: 'direct' | 'group' | 'all';
  before?: string;
  limit?: number;
}

export interface ListMessagesParams {
  before?: string;
  limit?: number;
}

const VALID_CONVERSATION_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$|^[0-9a-f]{24}$/i;

export function isValidConversationId(id?: string | null): id is string {
  return Boolean(id && VALID_CONVERSATION_ID_RE.test(id));
}

function unwrapResponseData<T>(res: T | { data: T }): T {
  return res && typeof res === 'object' && 'data' in res
    ? (res as { data: T }).data
    : (res as T);
}

export interface MessageTranslationResult {
  translatedText: string;
  detectedLang: string;
  sourceLang: string;
  targetLang: string;
  fromCache: boolean;
}

export const chatApi = {
  async listConversations(params: ListConversationsParams = {}): Promise<Conversation[]> {
    const query = new URLSearchParams();
    if (params.kind) query.set('kind', params.kind);
    if (params.before) query.set('before', params.before);
    if (params.limit) query.set('limit', String(params.limit));

    const qs = query.toString();
    const url = `/api/chat/conversations${qs ? `?${qs}` : ''}`;
    const res = await apiFetch<{ data: Conversation[] }>(url);
    return res.data || [];
  },

  async listMessages(
    conversationId: string,
    params: ListMessagesParams = {}
  ): Promise<{ data: ChatMessage[]; hasMore: boolean }> {
    const query = new URLSearchParams();
    if (params.before) query.set('before', params.before);
    if (params.limit) query.set('limit', String(params.limit));

    const qs = query.toString();
    const url = `/api/chat/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`;
    return apiFetch<{ data: ChatMessage[]; hasMore: boolean }>(url, { headers: { 'X-Explicit-Read': '1' } });
  },

  async createDirect(peerUserId: string): Promise<{
    conversationId: string;
    requestState?: 'active' | 'pending' | 'rejected' | null;
    request_state?: 'active' | 'pending' | 'rejected' | null;
  }> {
    let raw:
      | {
          conversationId?: string;
          id?: string;
          requestState?: 'active' | 'pending' | 'rejected' | null;
          request_state?: 'active' | 'pending' | 'rejected' | null;
        }
      | {
          data: {
            id?: string;
            conversationId?: string;
            requestState?: 'active' | 'pending' | 'rejected' | null;
            request_state?: 'active' | 'pending' | 'rejected' | null;
          };
        };
    try {
      raw = await apiFetch('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ peerUserId }),
      });
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 403 &&
        (err.data as { error?: { code?: string } } | undefined)?.error?.code === 'dm_not_allowed'
      ) {
        toast({
          variant: 'destructive',
          title: 'Cannot start conversation',
          description: 'This user only accepts messages from people they follow',
        });
      }
      throw err;
    }
    const payload = unwrapResponseData(raw);
    const requestState = payload.requestState ?? payload.request_state ?? null;
    return {
      conversationId: payload.conversationId ?? payload.id ?? '',
      requestState,
      request_state: payload.request_state ?? requestState,
    };
  },

  async listRequests(): Promise<Conversation[]> {
    const res = await apiFetch<{ data: Conversation[] }>('/api/chat/conversations/requests');
    return res.data || [];
  },

  async acceptRequest(conversationId: string): Promise<Conversation> {
    return apiFetch<Conversation>(`/api/chat/conversations/${conversationId}/accept-request`, {
      method: 'POST',
    });
  },

  async rejectRequest(conversationId: string): Promise<void> {
    await apiFetch<void>(`/api/chat/conversations/${conversationId}/reject-request`, {
      method: 'POST',
    });
  },

  async createGroup(name: string, memberIds: string[]): Promise<{ conversationId: string }> {
    const raw = await apiFetch<
      | { conversationId?: string; id?: string }
      | { data: { id?: string; conversationId?: string } }
    >('/api/chat/conversations/group', {
      method: 'POST',
      body: JSON.stringify({ name, memberIds }),
    });
    const payload = unwrapResponseData(raw);
    return {
      conversationId: payload.conversationId ?? payload.id ?? '',
    };
  },

  async addMembers(conversationId: string, userIds: string[]): Promise<void> {
    await apiFetch(`/api/chat/conversations/${conversationId}/members`, {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    });
  },

  async removeMember(conversationId: string, userId: string): Promise<void> {
    await apiFetch(`/api/chat/conversations/${conversationId}/members/${userId}`, {
      method: 'DELETE',
    });
  },

  async renameGroup(conversationId: string, name: string): Promise<void> {
    await apiFetch(`/api/chat/conversations/${conversationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
  },

  async listMembers(
    conversationId: string,
    params: { before?: string; limit?: number } = {}
  ): Promise<{ data: ConversationMember[]; hasMore: boolean }> {
    const query = new URLSearchParams();
    if (params.before) query.set('before', params.before);
    if (params.limit) query.set('limit', String(params.limit));

    const qs = query.toString();
    const url = `/api/chat/conversations/${conversationId}/members${qs ? `?${qs}` : ''}`;
    return apiFetch<{ data: ConversationMember[]; hasMore: boolean }>(url);
  },

  async updateMemberRole(
    conversationId: string,
    userId: string,
    role: 'admin' | 'member'
  ): Promise<{ conversationId: string; userId: string; role: 'admin' | 'member' }> {
    const res = await apiFetch<{
      data: { conversationId: string; userId: string; role: 'admin' | 'member' };
    }>(`/api/chat/conversations/${conversationId}/members/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    return res.data;
  },

  async createInvite(
    conversationId: string,
    params: { expiresInHours?: number; maxUses?: number } = {}
  ): Promise<ConversationInvite> {
    const res = await apiFetch<{ data: ConversationInvite }>(
      `/api/chat/conversations/${conversationId}/invites`,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
    return res.data;
  },

  async revokeInvite(conversationId: string, code: string): Promise<void> {
    await apiFetch(`/api/chat/conversations/${conversationId}/invites/${code}`, {
      method: 'DELETE',
    });
  },

  async listInvites(conversationId: string): Promise<ConversationInvite[]> {
    const res = await apiFetch<{ data: ConversationInvite[] }>(
      `/api/chat/conversations/${conversationId}/invites`
    );
    return res.data || [];
  },

  async joinConversation(code: string): Promise<Conversation> {
    const res = await apiFetch<{ data: Conversation }>(`/api/chat/conversations/join/${code}`, {
      method: 'POST',
    });
    return res.data;
  },

  async sendMessageHttp(
    conversationId: string,
    body: string | null,
    clientId?: string,
    replyToId?: string,
    forwardOf?: { messageId: string; conversationId: string; senderId?: string },
    encryption?: {
      encrypted: boolean;
      group_encrypted?: boolean;
      envelope?: {
        type: number | string;
        ciphertext: string;
        senderDeviceId?: string;
        iv?: string;
        distributionId?: string;
      };
      envelopes?: Array<{
        deviceId: string;
        recipientUserId?: string;
        envelope: {
          type: number | string;
          ciphertext: string;
          senderDeviceId?: string;
          iv?: string;
          distributionId?: string;
        };
      }>;
      recipientEncryption?: Array<{ userId: string; encrypted: boolean }>;
      encryptionFallback?: 'encrypt_error';
    }
  ): Promise<{ message: ChatMessage }> {
    const hasPlaintextRecipients = Boolean(
      encryption?.recipientEncryption?.some((entry) => !entry.encrypted)
    );
    const payload = encryption?.encrypted
      ? {
          encrypted: true,
          ...(encryption.group_encrypted ? { group_encrypted: true } : {}),
          ...(encryption.envelope ? { envelope: encryption.envelope } : {}),
          ...(encryption.envelopes?.length ? { envelopes: encryption.envelopes } : {}),
          ...(encryption.recipientEncryption?.length
            ? { recipientEncryption: encryption.recipientEncryption }
            : {}),
          ...(hasPlaintextRecipients ? { body: body ?? '' } : {}),
          replyToId,
          forwardOf,
        }
      : {
          body: body ?? '',
          clientId,
          replyToId,
          forwardOf,
          ...(encryption?.encryptionFallback
            ? { encryptionFallback: encryption.encryptionFallback }
            : {}),
        };

    const raw = await apiFetch<{ message?: ChatMessage } | { data?: ChatMessage } | ChatMessage>(
      `/api/chat/conversations/${conversationId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (raw && typeof raw === 'object') {
      if ('message' in raw && raw.message) {
        return { message: raw.message };
      }
      if ('data' in raw && raw.data) {
        return { message: raw.data };
      }
    }
    return { message: raw as ChatMessage };
  },

  async getMessage(
    conversationId: string,
    messageId: string
  ): Promise<{ data: ChatMessage }> {
    return apiFetch<{ data: ChatMessage }>(
      `/api/chat/conversations/${conversationId}/messages/${messageId}`
    );
  },

  async markReadHttp(conversationId: string, messageId?: string): Promise<void> {
    await apiFetch(`/api/chat/conversations/${conversationId}/read`, {
      method: 'POST',
      body: JSON.stringify({ messageId }),
    });
  },

  async enableConversationEncryption(
    conversationId: string
  ): Promise<{ id: string; encryptionLocked: boolean; encryption_locked: boolean }> {
    const res = await apiFetch<{
      data: { id: string; encryptionLocked: boolean; encryption_locked: boolean };
    }>(`/api/chat/conversations/${conversationId}/encryption`, {
      method: 'POST',
    });
    return res.data;
  },

  async publishSenderKeyDistributions(
    conversationId: string,
    payload: {
      distributionId: string;
      senderKeyId?: string;
      envelopes: Array<{
        recipientUserId: string;
        recipientDeviceId?: string;
        envelope: {
          type: number;
          ciphertext: string;
          senderDeviceId: string;
        };
      }>;
    }
  ): Promise<{ conversationId: string; distributionId: string; recipientCount: number }> {
    const res = await apiFetch<{
      data: { conversationId: string; distributionId: string; recipientCount: number };
    }>(`/api/chat/conversations/${conversationId}/sender-keys`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getSenderKeyDistributions(conversationId: string): Promise<
    Array<{
      conversationId: string;
      senderId: string;
      distributionId: string;
      senderKeyId: string;
      recipientDeviceId?: string;
      envelope: {
        type: number;
        ciphertext: string;
        senderDeviceId: string;
      };
      createdAt: string;
    }>
  > {
    const res = await apiFetch<{ data: any[] }>(
      `/api/chat/conversations/${conversationId}/sender-keys`
    );
    return res.data || [];
  },

  async deleteMessage(conversationId: string, messageId: string): Promise<void> {
    await apiFetch(`/api/chat/conversations/${conversationId}/messages/${messageId}`, {
      method: 'DELETE',
    });
  },

  // Users & Profiles Discovery
  async searchUsers(q: string, limit = 20): Promise<PublicUser[]> {
    if (!q || !q.trim()) return [];
    const url = `/api/core/users/search?q=${encodeURIComponent(q.trim())}&limit=${limit}`;
    const res = await apiFetch<{ users: PublicUser[] }>(url);
    return res.users || [];
  },

  async getUserByUsername(username: string): Promise<PublicUser> {
    return apiFetch<PublicUser>(`/api/core/users/by-username/${encodeURIComponent(username)}`);
  },

  async getUserById(userId: string): Promise<PublicUser> {
    return apiFetch<PublicUser>(`/api/core/users/${encodeURIComponent(userId)}`);
  },

  // Relationships: Block / Mute
  async getRelationship(userId: string): Promise<UserRelationship> {
    const res = await apiFetch<any>(`/api/core/relationships/${userId}`);
    const muteState: MuteState = res?.mute || res?.muted || {
      calls: false,
      messages: false,
      until: null,
    };
    return {
      blocked: Boolean(res?.blocked),
      mute: muteState,
      muted: muteState,
    };
  },

  async getBlockedUsers(): Promise<{ blocked: BlockedUser[] }> {
    return apiFetch<{ blocked: BlockedUser[] }>('/api/core/relationships/blocked');
  },

  async blockUser(userId: string): Promise<void> {
    await apiFetch(`/api/core/relationships/${userId}/block`, {
      method: 'POST',
    });
  },

  async unblockUser(userId: string): Promise<void> {
    await apiFetch(`/api/core/relationships/${userId}/block`, {
      method: 'DELETE',
    });
  },

  async muteUser(
    userId: string,
    options: { calls?: boolean; messages?: boolean; until?: string | null } = {
      calls: true,
      messages: true,
    }
  ): Promise<void> {
    await apiFetch(`/api/core/relationships/${userId}/mute`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
  },

  async unmuteUser(userId: string): Promise<void> {
    await apiFetch(`/api/core/relationships/${userId}/mute`, {
      method: 'DELETE',
    });
  },

  // Message Edit & Starred
  async editMessage(
    conversationId: string,
    messageId: string,
    body: string
  ): Promise<ChatMessage> {
    const res = await apiFetch<{ data: ChatMessage }>(
      `/api/chat/conversations/${conversationId}/messages/${messageId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ body }),
      }
    );
    return res.data;
  },

  async starMessage(conversationId: string, messageId: string): Promise<void> {
    await apiFetch(
      `/api/chat/conversations/${conversationId}/messages/${messageId}/star`,
      {
        method: 'POST',
      }
    );
  },

  async unstarMessage(conversationId: string, messageId: string): Promise<void> {
    await apiFetch(
      `/api/chat/conversations/${conversationId}/messages/${messageId}/star`,
      {
        method: 'DELETE',
      }
    );
  },

  async listStarred(
    params: { limit?: number; before?: string } = {}
  ): Promise<{ data: import('./chat-types').StarredMessage[]; hasMore: boolean }> {
    const query = new URLSearchParams();
    if (params.limit) query.set('limit', String(params.limit));
    if (params.before) query.set('before', params.before);
    const qs = query.toString();
    return apiFetch<{ data: import('./chat-types').StarredMessage[]; hasMore: boolean }>(
      `/api/chat/starred${qs ? `?${qs}` : ''}`
    );
  },

  // Message Reactions
  async addReaction(
    conversationId: string,
    messageId: string,
    emoji: string
  ): Promise<{ reactions: import('./chat-types').ReactionSummary[] }> {
    const encoded = encodeURIComponent(emoji);
    const res = await apiFetch<{ data: { reactions: import('./chat-types').ReactionSummary[] } }>(
      `/api/chat/conversations/${conversationId}/messages/${messageId}/reactions/${encoded}`,
      {
        method: 'PUT',
      }
    );
    return res.data;
  },

  async removeReaction(
    conversationId: string,
    messageId: string,
    emoji: string
  ): Promise<{ reactions: import('./chat-types').ReactionSummary[] }> {
    const encoded = encodeURIComponent(emoji);
    const res = await apiFetch<{ data: { reactions: import('./chat-types').ReactionSummary[] } }>(
      `/api/chat/conversations/${conversationId}/messages/${messageId}/reactions/${encoded}`,
      {
        method: 'DELETE',
      }
    );
    return res.data;
  },

  async searchMessages(
    q: string,
    conversationId?: string,
    limit: number = 20
  ): Promise<import('./chat-types').SearchMessageResult[]> {
    const query = new URLSearchParams();
    query.set('q', q);
    if (conversationId) query.set('conversationId', conversationId);
    if (limit) query.set('limit', String(limit));

    const res = await apiFetch<{ data: import('./chat-types').SearchMessageResult[] }>(
      `/api/chat/search/messages?${query.toString()}`
    );
    return res.data || [];
  },

  async listMentions(params?: {
    scope?: 'spaces' | 'all';
    limit?: number;
    before?: string;
  }): Promise<import('./chat-types').MentionsResponse> {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.before) query.set('before', params.before);
    if (params?.scope) query.set('scope', params.scope);
    const qs = query.toString();
    return apiFetch<import('./chat-types').MentionsResponse>(
      `/api/chat/users/me/mentions${qs ? `?${qs}` : ''}`
    );
  },

  async markMentionsRead(params?: {
    conversationId?: string;
    messageId?: string;
  }): Promise<{ ok: boolean; markedCount: number }> {
    return apiFetch<{ ok: boolean; markedCount: number }>(
      '/api/chat/users/me/mentions/read',
      {
        method: 'POST',
        body: JSON.stringify(params ?? {}),
      }
    );
  },

  async pinMessage(conversationId: string, messageId: string): Promise<void> {
    await apiFetch(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/pin`,
      { method: 'POST' }
    );
  },

  async unpinMessage(conversationId: string, messageId: string): Promise<void> {
    await apiFetch(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/pin`,
      { method: 'DELETE' }
    );
  },

  async listPinnedMessages(
    conversationId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<{
    data: import('./chat-types').ChatMessage[];
    hasMore: boolean;
    nextCursor?: string | null;
  }> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    const q = qs.toString();
    return apiFetch<{
      data: import('./chat-types').ChatMessage[];
      hasMore: boolean;
      nextCursor?: string | null;
    }>(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/pinned${q ? `?${q}` : ''}`
    );
  },

  async createThread(
    conversationId: string,
    messageId: string,
    input: { title?: string; autoArchiveMinutes?: number } = {}
  ): Promise<{ thread: import('./chat-types').SpaceThread }> {
    return apiFetch<{ thread: import('./chat-types').SpaceThread }>(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/thread`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  async getThreadByMessage(
    conversationId: string,
    messageId: string
  ): Promise<{
    thread: import('./chat-types').SpaceThread;
    parentMessage: {
      id: string;
      conversationId: string;
      senderId: string | null;
      body: string;
      createdAt: string;
      deleted: boolean;
      author: import('./chat-types').ThreadParticipant | null;
    };
  }> {
    return apiFetch(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/thread`
    );
  },

  async listChannelThreads(
    conversationId: string,
    includeArchived = false
  ): Promise<{ threads: import('./chat-types').SpaceThread[] }> {
    return apiFetch(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/threads?includeArchived=${
        includeArchived ? 'true' : 'false'
      }`
    );
  },

  async archiveThread(threadId: string): Promise<{ thread: import('./chat-types').SpaceThread }> {
    return apiFetch(`/api/chat/threads/${encodeURIComponent(threadId)}/archive`, {
      method: 'POST',
    });
  },

  async unarchiveThread(threadId: string): Promise<{ thread: import('./chat-types').SpaceThread }> {
    return apiFetch(`/api/chat/threads/${encodeURIComponent(threadId)}/unarchive`, {
      method: 'POST',
    });
  },

  async listForumThreads(
    conversationId: string,
    params: { tag?: string; limit?: number; offset?: number; includeArchived?: boolean } = {}
  ): Promise<{
    threads: import('./chat-types').SpaceThread[];
    availableTags: string[];
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  }> {
    const qs = new URLSearchParams();
    if (params.tag) qs.set('tag', params.tag);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.offset !== undefined) qs.set('offset', String(params.offset));
    if (params.includeArchived) qs.set('includeArchived', 'true');
    const q = qs.toString();
    return apiFetch(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/forum/threads${
        q ? `?${q}` : ''
      }`
    );
  },

  async createForumThread(
    conversationId: string,
    input: { title: string; body: string; tags?: string[] }
  ): Promise<{
    thread: import('./chat-types').SpaceThread;
    starterMessage: import('./chat-types').ChatMessage;
  }> {
    return apiFetch(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/forum/threads`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  async translateMessage(
    messageId: string,
    targetLang?: string
  ): Promise<MessageTranslationResult> {
    const qs = targetLang ? `?lang=${encodeURIComponent(targetLang)}` : '';
    return apiFetch<MessageTranslationResult>(
      `/api/chat/messages/${encodeURIComponent(messageId)}/translate${qs}`,
      {
        method: 'POST',
      }
    );
  },

  async sendStickerMessage(
    conversationId: string,
    stickerId: string,
    replyToId?: string
  ): Promise<import('./chat-types').ChatMessage> {
    const res = await apiFetch<{ data: import('./chat-types').ChatMessage }>(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/sticker`,
      {
        method: 'POST',
        body: JSON.stringify({
          stickerId,
          ...(replyToId ? { replyToId } : {}),
        }),
      }
    );
    return res.data;
  },

  async addStickerReaction(
    conversationId: string,
    messageId: string,
    stickerId: string
  ): Promise<{ reactions: import('./chat-types').ReactionSummary[] }> {
    const res = await apiFetch<{ data: { reactions: import('./chat-types').ReactionSummary[] } }>(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/reactions/sticker/${encodeURIComponent(stickerId)}`,
      { method: 'PUT' }
    );
    return res.data;
  },

  async removeStickerReaction(
    conversationId: string,
    messageId: string,
    stickerId: string
  ): Promise<{ reactions: import('./chat-types').ReactionSummary[] }> {
    const res = await apiFetch<{ data: { reactions: import('./chat-types').ReactionSummary[] } }>(
      `/api/chat/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(
        messageId
      )}/reactions/sticker/${encodeURIComponent(stickerId)}`,
      { method: 'DELETE' }
    );
    return res.data;
  },
};
