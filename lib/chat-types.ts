export type ConversationKind = 'direct' | 'group';

export type EncryptionStatus = 'encrypted' | 'partial' | 'plaintext';

export interface RecipientEncryptionEntry {
  userId: string;
  encrypted: boolean;
}

export interface MessageSummary {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  encrypted?: boolean;
  encryptionStatus?: EncryptionStatus;
}

export interface Conversation {
  id: string;
  kind: ConversationKind;
  peerUserId?: string;
  name?: string;
  ownerId?: string;
  memberCount?: number;
  unreadCount: number;
  lastMessage: MessageSummary | null;
  lastMessageAt: string | null;
  // Hydrated peer profile for UI convenience
  peerProfile?: PublicUser | null;
  // Message request state
  requestState?: 'active' | 'pending' | 'rejected' | null;
  request_state?: 'active' | 'pending' | 'rejected' | null;
  isPending?: boolean;
  senderId?: string;
  createdAt?: string;
  encryptionLocked?: boolean;
  encryption_locked?: boolean;
}

export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface ReactionSummary {
  emoji: string;
  count: number;
  userIds: string[];
  stickerId?: string;
  stickerUrl?: string;
  stickerName?: string;
}

export interface MessagePreview {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  deleted: boolean;
}

export interface ForwardedFromInfo {
  senderId: string;
  messageId?: string;
  conversationId?: string;
}

export interface ThreadParticipant {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

export interface ThreadSummary {
  threadConversationId: string;
  messageCount: number;
  lastMessageAt: string;
  archivedAt: string | null;
  participantIds: string[];
}

export interface SpaceThread {
  threadConversationId: string;
  parentConversationId: string;
  parentMessageId: string | null;
  createdBy: string;
  author: ThreadParticipant | null;
  createdAt: string;
  lastMessageAt: string;
  archivedAt: string | null;
  autoArchiveMinutes: number;
  messageCount: number;
  participantIds: string[];
  participants: ThreadParticipant[];
  title: string | null;
  tags: string[];
  starterMessage?: {
    id: string;
    body: string;
    createdAt: string;
    deleted?: boolean;
  } | null;
}

export interface ChatMessageEnvelope {
  type: number | string;
  ciphertext: string;
  senderDeviceId?: string;
  distributionId?: string;
  iv?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  status?: MessageStatus;
  clientId?: string;
  senderProfile?: PublicUser | null;
  reactions?: ReactionSummary[];
  replyToId?: string | null;
  replyTo?: MessagePreview | null;
  forwardedFrom?: ForwardedFromInfo | null;
  kind?: string | null;
  mentions?: string[];
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  threadSummary?: ThreadSummary;
  encrypted?: boolean;
  encryptionStatus?: EncryptionStatus;
  recipientEncryption?: RecipientEncryptionEntry[] | null;
  envelope?: ChatMessageEnvelope | null;
  envelopes?: Array<{
    deviceId: string;
    recipientUserId?: string;
    envelope: ChatMessageEnvelope;
  }> | null;
  decryptionError?: boolean;
  isBot?: boolean;
  botName?: string | null;
  botAvatarUrl?: string | null;
  ephemeral?: boolean;
  cards?: Array<Record<string, unknown>>;
  panels?: Array<Record<string, unknown>>;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  interactionId?: string | null;
  fileKey?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  isEncrypted?: boolean;
}

export interface MentionItem {
  conversationId: string;
  messageId: string;
  body: string;
  senderId: string;
  spaceId?: string | null;
  channelId?: string | null;
  isRead?: boolean;
  sender: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  };
  conversationPreview: {
    kind: string;
    name: string | null;
    peerName: string | null;
    avatarUrl: string | null;
  };
  createdAt: string;
}

export interface MentionsResponse {
  data: MentionItem[];
  hasMore: boolean;
  unreadCount?: number;
}

export interface ConversationMember {
  userId: string;
  joinedAt: string;
  role: 'owner' | 'admin' | 'member';
  profile?: PublicUser | null;
}

export interface ConversationInvite {
  code: string;
  url: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
}

import type { ConnectedSocialAccount } from './types';

export interface PublicUser {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  verificationCategory?: string | null;
  isPrivate?: boolean;
  isFollowingTarget?: boolean;
  hasPendingRequest?: boolean;
  pendingRequestId?: string | null;
  bannerUrl?: string | null;
  bio?: string | null;
  about?: string | null;
  followerCount?: number;
  followingCount?: number;
  postCount?: number;
  isFollowingViewer?: boolean;
  isFollowedByViewer?: boolean;
  connectedAccounts?: ConnectedSocialAccount[];
  createdAt?: string;
}

export interface MuteState {
  calls: boolean;
  messages: boolean;
  until?: string | null;
}

export interface UserRelationship {
  blocked: boolean;
  mute?: MuteState;
  muted?: MuteState;
}

export interface BlockedUser {
  userId: string;
  blockedAt: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
}

// WebSocket Frames
export interface WSBaseFrame {
  type: string;
  id?: string;
  ackId?: string;
}

export interface WSErrorPayload {
  code: string;
  message: string;
}

export interface WSMessageSentPayload {
  conversationId: string;
  clientId?: string;
  delivered: boolean;
  message?: ChatMessage;
}

export interface WSMessageNewPayload {
  silent?: boolean;
  message: ChatMessage;
  senderId: string;
}

export interface WSMessageReadPayload {
  conversationId: string;
  userId: string;
  messageId: string;
  readAt: string;
}

export interface WSTypingUpdatePayload {
  conversationId: string;
  userId: string;
  typing?: boolean;
  isTyping?: boolean;
}

export type WSTypingPayload = WSTypingUpdatePayload;

export type PresenceStateValue = 'active' | 'away' | 'focus' | 'hidden' | 'offline';

export interface WSPresenceUpdatePayload {
  userId: string;
  status?: 'online' | 'offline';
  state?: PresenceStateValue;
  online?: boolean;
  lastSeenAt?: string;
}

export type WSPresencePayload = WSPresenceUpdatePayload;

export interface WSConversationEventPayload {
  conversationId: string;
  userId?: string;
  name?: string;
  operatorId?: string;
}

export interface StarredMessage {
  userId: string;
  starredAt: string;
  conversationId: string;
  messageId: string;
  message: ChatMessage | null;
}

export interface WSMessageEditedPayload {
  conversationId: string;
  messageId: string;
  senderId: string;
  body: string;
  editedAt: string;
  message?: ChatMessage;
}

export interface WSMessageStarredPayload {
  userId: string;
  conversationId: string;
  messageId: string;
  starredAt: string;
}

export interface WSMessageUnstarredPayload {
  userId: string;
  conversationId: string;
  messageId: string;
  at: string;
}

export interface WSReactionAddedPayload {
  conversationId: string;
  messageId: string;
  emoji: string;
  userId: string;
  createdAt: string;
  stickerId?: string;
  stickerUrl?: string;
  stickerName?: string;
}

export interface WSReactionRemovedPayload {
  conversationId: string;
  messageId: string;
  emoji: string;
  userId: string;
}

export interface SearchMessageResult {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  highlightedBody: string;
  createdAt: string;
}
