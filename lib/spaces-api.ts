import {
  ALL_PERMISSIONS,
  DEFAULT_EVERYONE_PERMISSIONS,
  PermissionBits,
  canConnectVoice,
  canCreateInvites,
  canDeafenMembers,
  canManageChannels,
  canManageMessages,
  canManageNicknames,
  canManageRoles,
  canManageSpace,
  canMuteMembers,
  canSend,
  canSpeak,
  canVideo,
  canView,
  hasPermission,
  isAdministrator,
  parsePermissions,
  resolvePermissions,
} from '@nebron/permissions';
import { apiFetch } from './api';
import { normalizeStorageUrl } from './utils';

export function canKickMembers(perms: bigint): boolean {
  return hasPermission(perms, PermissionBits.KICK_MEMBERS);
}

export function canBanMembers(perms: bigint): boolean {
  return hasPermission(perms, PermissionBits.BAN_MEMBERS);
}

export {
  ALL_PERMISSIONS,
  DEFAULT_EVERYONE_PERMISSIONS,
  PermissionBits,
  canConnectVoice,
  canCreateInvites,
  canDeafenMembers,
  canManageChannels,
  canManageMessages,
  canManageNicknames,
  canManageRoles,
  canManageSpace,
  canMuteMembers,
  canSend,
  canSpeak,
  canVideo,
  canView,
  hasPermission,
  isAdministrator,
  parsePermissions,
  resolvePermissions,
};

export interface WelcomeScreenConfig {
  enabled: boolean;
  title: string;
  description: string;
  channels: string[];
  questions: string[];
}

export type SpaceVisibility = 'public' | 'unlisted' | 'private' | 'open';

export interface OpenChannelMessage {
  id: string;
  conversationId: string;
  senderId: string | null;
  sender: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  } | null;
  body: string | null;
  kind?: string | null;
  deleted: boolean;
  createdAt: string;
  editedAt: string | null;
  replyToId: string | null;
  replyPreview: {
    id: string;
    senderId: string;
    body: string | null;
    deleted: boolean;
  } | null;
  fileKey: string | null;
  fileSize: number | null;
  mimeType: string | null;
  reactions: Array<{ emoji: string; count: number; userIds?: string[] }>;
  components: Array<Record<string, unknown>> | null;
}

export interface OpenVoiceParticipant {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  muted?: boolean;
  deafened?: boolean;
}

export interface OpenSpaceDetail {
  space: {
    id: string;
    name: string;
    description: string | null;
    iconUrl: string | null;
    bannerUrl: string | null;
    memberCount: number;
    onlineCount: number;
    verified: boolean;
    category: string | null;
    visibility: 'open';
  };
  categories: SpaceCategory[];
  channels: SpaceChannel[];
  voiceStates?: Record<string, OpenVoiceParticipant[]>;
  joined: boolean;
}
export type SpaceTemplateId = 'gaming' | 'community' | 'study' | 'team';

export interface SpaceTemplatePreview {
  id: SpaceTemplateId;
  label: string;
  description: string;
  channels: string[];
  roles: string[];
}

export const SPACE_TEMPLATE_CATALOG: SpaceTemplatePreview[] = [
  {
    id: 'gaming',
    label: 'Gaming Squad',
    description: 'Squad comms, highlights, announcements, and multiple voice lobbies.',
    channels: ['#general', '#announcements', '#clips', '#memes', 'General Voice', 'Gaming 1', 'Gaming 2'],
    roles: ['@everyone', '@moderator', '@admin'],
  },
  {
    id: 'community',
    label: 'Community Hub',
    description: 'Introductions, announcements, casual hangouts, and contributors.',
    channels: ['#general', '#introductions', '#announcements', '#random', 'Community Voice'],
    roles: ['@everyone', '@contributor', '@moderator'],
  },
  {
    id: 'study',
    label: 'Study Group',
    description: 'Resources, Q&A discussions, mentors, and quiet study voice.',
    channels: ['#general', '#resources', '#questions', 'Study Voice'],
    roles: ['@everyone', '@mentor'],
  },
  {
    id: 'team',
    label: 'Project Team',
    description: 'Releases, daily async standups, team leads, and voice syncs.',
    channels: ['#general', '#announcements', '#standup', 'Team Voice'],
    roles: ['@everyone', '@lead'],
  },
];

export interface Space {
  id: string;
  name: string;
  iconKey: string | null;
  bannerKey: string | null;
  description: string | null;
  visibility?: SpaceVisibility;
  category?: string | null;
  verified?: boolean;
  ownerId: string;
  memberCount: number;
  defaultRoleId: string;
  welcomeScreen?: WelcomeScreenConfig | null;
  afkChannelId?: string | null;
  afkTimeoutSeconds?: number;
  encryptionEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoverSpaceItem {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  bannerUrl: string | null;
  memberCount: number;
  onlineCount: number;
  verified: boolean;
  category: string | null;
  visibility: SpaceVisibility;
  joined: boolean;
  pendingRequest?: boolean;
}

export interface SpaceJoinRequest {
  id: string;
  spaceId: string;
  userId: string;
  user: {
    userId: string;
    username: string | null;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  };
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  rejectionReason: string | null;
}

export interface SpaceAuditLogEntry {
  id: string;
  actor: {
    userId: string;
    username: string | null;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  };
  action: string;
  target: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SpaceAnalyticsResponse {
  memberGrowth: Array<{ date: string; total: number; joined: number; left: number }>;
  messageActivity: Array<{ date: string; count: number }>;
  channelBreakdown: Array<{
    channelId: string;
    name: string;
    messageCount: number;
    uniqueAuthors: number;
  }>;
  voiceMinutes: Array<{ date: string; minutes: number }>;
  peakHours: Array<{ hour: number; avgActive: number }>;
  retentionCohorts: Array<{
    week: string;
    cohortSize: number;
    retained7d: number;
    retained30d: number;
  }>;
}

export interface SpaceCustomEmoji {
  id: string;
  spaceId: string;
  name: string;
  imageKey: string;
  imageUrl: string;
  uploadedBy: string;
  createdAt: string;
}

export interface SpaceCategory {
  id: string;
  spaceId: string;
  name: string;
  position: number;
  createdAt: string;
}

export interface ChannelPermissionOverride {
  targetType: 'role' | 'member';
  targetId: string;
  allow: string;
  deny: string;
}

export type SpaceChannelKind = 'text' | 'voice' | 'announcement' | 'forum';

export interface SpaceChannel {
  id: string;
  spaceId: string;
  categoryId: string | null;
  kind: SpaceChannelKind;
  name: string;
  topic: string | null;
  position: number;
  slowModeSeconds?: number;
  icon?: string | null;
  iconColor?: string | null;
  conversationId: string | null;
  permissionOverrides: ChannelPermissionOverride[];
  createdAt: string;
  updatedAt: string;
}

export interface SpaceRole {
  id: string;
  spaceId: string;
  name: string;
  color: string | null;
  position: number;
  permissions: string;
  isDefault: boolean;
  isManaged: boolean;
  createdAt: string;
}

export interface MemberRoleSummary {
  id: string;
  name: string;
  color: string | null;
  position: number;
}

export interface SpaceMember {
  userId: string;
  spaceId: string;
  username?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  verified?: boolean;
  isPrivate?: boolean;
  roles: MemberRoleSummary[] | string[];
  roleIds?: string[];
  topRole?: MemberRoleSummary | null;
  online?: boolean;
  nickname: string | null;
  joinedAt: string;
  timeoutUntil: string | null;
  isOwner: boolean;
}

export type MuteDuration = 'hour' | '8hours' | 'week' | 'forever' | null;

export interface SpaceMutesResponse {
  spaceMutedUntil: string | null;
  spaceMuted: boolean;
  channelMutes: Array<{ channelId: string; mutedUntil: string | null }>;
}

export interface SpaceUnreadResponse {
  channels: Array<{
    channelId: string;
    conversationId: string;
    unreadCount: number;
    hasMention: boolean;
    mentionCount?: number;
    lastMessageAt: string | null;
  }>;
  spaceUnreadCount: number;
  spaceHasMention: boolean;
}

export interface SpaceInvite {
  code: string;
  url?: string;
  spaceId: string;
  createdBy: string;
  maxUses: number | null;
  uses: number;
  usedBy?: Array<{ userId: string; username: string | null; joinedAt: string }>;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface SpaceBan {
  spaceId: string;
  userId: string;
  bannedBy: string;
  reason: string | null;
  createdAt: string;
}

export interface SpaceCreateResponse {
  space: Space;
  categories: SpaceCategory[];
  channels: SpaceChannel[];
  roles: SpaceRole[];
  myPermissions: string;
}

export interface SpaceDetailResponse {
  space: Space;
  categories: SpaceCategory[];
  channels: SpaceChannel[];
  roles: SpaceRole[];
  myRoles: SpaceRole[];
  myPermissions: string;
  isOwner: boolean;
}

export function firstSpaceChannel({ channels }: SpaceDetailResponse) {
  return channels.find((channel) => channel.kind !== 'voice') ?? channels[0];
}

export interface SpaceMembersResponse {
  data?: SpaceMember[];
  members: SpaceMember[];
  hasMore?: boolean;
  nextCursor: string | null;
}

export function getMemberRoleIds(member: SpaceMember): string[] {
  if (Array.isArray(member.roleIds)) return member.roleIds;
  return (member.roles || []).map((r) => (typeof r === 'string' ? r : r.id));
}

export interface SpacePermissionsResponse {
  userId: string;
  spaceId: string;
  channelId?: string;
  isMember: boolean;
  isOwner: boolean;
  permissions: string;
}

export interface VoiceJoinResponse {
  token: string;
  roomName: string;
  livekitUrl: string;
  canPublish: boolean;
  canPublishVideo?: boolean;
  videoLimitReached?: boolean;
  videoLimit?: number;
  serverMuted?: boolean;
  serverDeafened?: boolean;
  isAfkChannel?: boolean;
}

export interface SpaceVoiceParticipant {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  muted: boolean;
  deafened: boolean;
  serverMuted: boolean;
  serverDeafened: boolean;
  video: boolean;
  speaking: boolean;
  joinedAt: string;
}

export interface SpaceVoiceStateResponse {
  participants: SpaceVoiceParticipant[];
  count: number;
  videoLimit: number;
}

export interface VoicePreferences {
  userId: string;
  pushToTalk: boolean;
  pttKey: string;
  afkAutoMove: boolean;
}

export interface PermissionMetaItem {
  key: keyof typeof PermissionBits;
  bit: bigint;
  label: string;
  description: string;
}

export interface PermissionGroupMeta {
  id: string;
  title: string;
  items: PermissionMetaItem[];
}

export const PERMISSION_GROUPS: PermissionGroupMeta[] = [
  {
    id: 'general',
    title: 'General Server Permissions',
    items: [
      {
        key: 'VIEW_CHANNEL',
        bit: PermissionBits.VIEW_CHANNEL,
        label: 'View Channels',
        description: 'Allows members to view channels by default (excluding private channels).',
      },
      {
        key: 'MANAGE_CHANNELS',
        bit: PermissionBits.MANAGE_CHANNELS,
        label: 'Manage Channels',
        description: 'Allows members to create, edit, reorder, and delete categories and channels.',
      },
      {
        key: 'MANAGE_ROLES',
        bit: PermissionBits.MANAGE_ROLES,
        label: 'Manage Roles',
        description: 'Allows members to create and edit roles below their highest role.',
      },
      {
        key: 'MANAGE_SPACE',
        bit: PermissionBits.MANAGE_SPACE,
        label: 'Manage Space',
        description: 'Allows members to change space name, icon, description, and view invites.',
      },
      {
        key: 'ADMINISTRATOR',
        bit: PermissionBits.ADMINISTRATOR,
        label: 'Administrator',
        description: 'Grants every permission and bypasses channel-specific overrides.',
      },
    ],
  },
  {
    id: 'membership',
    title: 'Membership & Moderation',
    items: [
      {
        key: 'CREATE_INVITES',
        bit: PermissionBits.CREATE_INVITES,
        label: 'Create Invites',
        description: 'Allows members to invite new people to join this space.',
      },
      {
        key: 'KICK_MEMBERS',
        bit: PermissionBits.KICK_MEMBERS,
        label: 'Kick Members',
        description: 'Allows removing lower-ranked members from the space.',
      },
      {
        key: 'BAN_MEMBERS',
        bit: PermissionBits.BAN_MEMBERS,
        label: 'Ban Members',
        description: 'Allows permanently banning lower-ranked members and viewing ban list.',
      },
      {
        key: 'MANAGE_NICKNAMES',
        bit: PermissionBits.MANAGE_NICKNAMES,
        label: 'Manage Nicknames',
        description: 'Allows changing server nicknames of other members.',
      },
    ],
  },
  {
    id: 'text',
    title: 'Text Channel Permissions',
    items: [
      {
        key: 'SEND_MESSAGES',
        bit: PermissionBits.SEND_MESSAGES,
        label: 'Send Messages',
        description: 'Allows members to send messages in text channels.',
      },
      {
        key: 'READ_HISTORY',
        bit: PermissionBits.READ_HISTORY,
        label: 'Read Message History',
        description: 'Allows reading prior messages sent in text channels.',
      },
      {
        key: 'MANAGE_MESSAGES',
        bit: PermissionBits.MANAGE_MESSAGES,
        label: 'Manage Messages',
        description: 'Allows deleting or moderating messages sent by other members.',
      },
      {
        key: 'EMBED_LINKS',
        bit: PermissionBits.EMBED_LINKS,
        label: 'Embed Links',
        description: 'Links posted by this member show rich previews.',
      },
      {
        key: 'ATTACH_FILES',
        bit: PermissionBits.ATTACH_FILES,
        label: 'Attach Files',
        description: 'Allows uploading media and files in channels.',
      },
      {
        key: 'ADD_REACTIONS',
        bit: PermissionBits.ADD_REACTIONS,
        label: 'Add Reactions',
        description: 'Allows reacting with emoji on channel messages.',
      },
      {
        key: 'MENTION_EVERYONE',
        bit: PermissionBits.MENTION_EVERYONE,
        label: 'Mention Everyone',
        description: 'Allows using @everyone or @here notifications.',
      },
    ],
  },
  {
    id: 'voice',
    title: 'Voice & Stage Permissions',
    items: [
      {
        key: 'CONNECT',
        bit: PermissionBits.CONNECT,
        label: 'Connect',
        description: 'Allows joining voice channels in this space.',
      },
      {
        key: 'SPEAK',
        bit: PermissionBits.SPEAK,
        label: 'Speak',
        description: 'Allows talking with microphone enabled inside voice channels.',
      },
      {
        key: 'VIDEO',
        bit: PermissionBits.VIDEO,
        label: 'Video & Screen Share',
        description: 'Allows camera video streaming and screen sharing in voice channels.',
      },
      {
        key: 'MUTE_MEMBERS',
        bit: PermissionBits.MUTE_MEMBERS,
        label: 'Mute Members',
        description: 'Allows muting other participants in voice channels.',
      },
      {
        key: 'DEAFEN_MEMBERS',
        bit: PermissionBits.DEAFEN_MEMBERS,
        label: 'Deafen Members',
        description: 'Allows deafening other participants in voice channels.',
      },
    ],
  },
];

export function hasBit(perms: string | bigint | undefined | null, bit: bigint): boolean {
  if (perms === undefined || perms === null) return false;
  try {
    return hasPermission(parsePermissions(perms), bit);
  } catch {
    return false;
  }
}

export function togglePermissionBit(perms: string | bigint, bit: bigint): string {
  const current = parsePermissions(perms);
  const next = (current & bit) === bit ? current & ~bit : current | bit;
  return next.toString();
}

export function getOverrideState(
  override: ChannelPermissionOverride | undefined,
  bit: bigint
): 'allow' | 'deny' | 'inherit' {
  if (!override) return 'inherit';
  if (hasBit(override.allow, bit)) return 'allow';
  if (hasBit(override.deny, bit)) return 'deny';
  return 'inherit';
}

export function setOverrideBit(
  override: ChannelPermissionOverride,
  bit: bigint,
  state: 'allow' | 'deny' | 'inherit'
): ChannelPermissionOverride {
  let allow = parsePermissions(override.allow);
  let deny = parsePermissions(override.deny);

  allow &= ~bit;
  deny &= ~bit;
  if (state === 'allow') {
    allow |= bit;
  } else if (state === 'deny') {
    deny |= bit;
  }

  return {
    ...override,
    allow: allow.toString(),
    deny: deny.toString(),
  };
}

export function groupChannelsByCategory(
  categories: SpaceCategory[],
  channels: SpaceChannel[]
): {
  categorized: Array<{ category: SpaceCategory; channels: SpaceChannel[] }>;
  uncategorized: SpaceChannel[];
} {
  const sortedCategories = [...categories].sort((a, b) => a.position - b.position);
  const sortedChannels = [...channels].sort((a, b) => a.position - b.position);

  const byCatId = new Map<string, SpaceChannel[]>();
  const uncategorized: SpaceChannel[] = [];

  for (const ch of sortedChannels) {
    if (ch.categoryId) {
      const list = byCatId.get(ch.categoryId) || [];
      list.push(ch);
      byCatId.set(ch.categoryId, list);
    } else {
      uncategorized.push(ch);
    }
  }

  return {
    categorized: sortedCategories.map((cat) => ({
      category: cat,
      channels: byCatId.get(cat.id) || [],
    })),
    uncategorized,
  };
}

export function getHighestRolePosition(roles: SpaceRole[], memberRoleIds: string[]): number {
  const memberRoleSet = new Set(memberRoleIds);
  let highest = 0;
  for (const r of roles) {
    if (r.isDefault || memberRoleSet.has(r.id)) {
      if (r.position > highest) {
        highest = r.position;
      }
    }
  }
  return highest;
}

export function getTopRoleColor(roles: SpaceRole[], memberRoleIds: string[]): string | null {
  const memberRoleSet = new Set(memberRoleIds);
  const matching = roles
    .filter((r) => !r.isDefault && memberRoleSet.has(r.id) && Boolean(r.color))
    .sort((a, b) => b.position - a.position);
  return matching[0]?.color || null;
}

export const spacesApi = {
  async listMySpaces(): Promise<Space[]> {
    const res = await apiFetch<{ spaces: Space[] }>('/api/spaces/spaces');
    return res.spaces || [];
  },

  async createSpace(input: {
    name: string;
    description?: string | null;
    visibility?: SpaceVisibility;
    category?: string | null;
  }): Promise<SpaceCreateResponse> {
    return apiFetch<SpaceCreateResponse>('/api/spaces/spaces', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async createFromTemplate(input: {
    templateId: SpaceTemplateId;
    name: string;
    description?: string | null;
    visibility?: SpaceVisibility;
  }): Promise<SpaceCreateResponse> {
    return apiFetch<SpaceCreateResponse>('/api/spaces/spaces/from-template', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getSpaceDetail(spaceId: string): Promise<SpaceDetailResponse> {
    return apiFetch<SpaceDetailResponse>(`/api/spaces/spaces/${spaceId}`);
  },

  async editSpace(
    spaceId: string,
    input: {
      name?: string;
      description?: string | null;
      iconKey?: string | null;
      bannerKey?: string | null;
      visibility?: SpaceVisibility;
      category?: string | null;
    }
  ): Promise<Space> {
    const res = await apiFetch<{ space: Space }>(`/api/spaces/spaces/${spaceId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.space;
  },

  async setSpaceEncryption(spaceId: string, enabled: boolean): Promise<Space> {
    const res = await apiFetch<{ space: Space }>(
      `/api/spaces/spaces/${spaceId}/encryption`,
      {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }
    );
    return res.space;
  },

  async deleteSpace(spaceId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}`, {
      method: 'DELETE',
    });
  },

  async createInvite(
    spaceId: string,
    input: { maxUses?: number | null; expiresInHours?: number | null } = {}
  ): Promise<SpaceInvite> {
    const res = await apiFetch<{ invite: SpaceInvite }>(`/api/spaces/spaces/${spaceId}/invites`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.invite;
  },

  async listInvites(spaceId: string): Promise<SpaceInvite[]> {
    const res = await apiFetch<{ invites: SpaceInvite[] }>(`/api/spaces/spaces/${spaceId}/invites`);
    return res.invites || [];
  },

  async revokeInvite(spaceId: string, code: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/invites/${encodeURIComponent(code)}`, {
      method: 'DELETE',
    });
  },

  async getInvitePreview(code: string): Promise<{
    code: string;
    space: {
      id: string;
      name: string;
      description: string | null;
      iconUrl: string | null;
      bannerUrl: string | null;
      memberCount: number;
      onlineCount: number;
      verified: boolean;
      category: string | null;
      visibility: string;
    };
  }> {
    return apiFetch(`/api/spaces/spaces/invites/${encodeURIComponent(code)}/preview`);
  },

  async joinViaInvite(code: string): Promise<{ space: Space; alreadyMember: boolean }> {
    return apiFetch<{ space: Space; alreadyMember: boolean }>(
      `/api/spaces/spaces/join/${encodeURIComponent(code)}`,
      {
        method: 'POST',
      }
    );
  },

  async listMembers(
    spaceId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<SpaceMembersResponse> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    const query = qs.toString();
    return apiFetch<SpaceMembersResponse>(
      `/api/spaces/spaces/${spaceId}/members${query ? `?${query}` : ''}`
    );
  },

  async kickMember(spaceId: string, userId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/members/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  },

  async banMember(spaceId: string, userId: string, reason?: string | null): Promise<void> {
    await apiFetch(`/api/spaces/spaces/${spaceId}/bans`, {
      method: 'POST',
      body: JSON.stringify({ userId, ...(reason ? { reason } : {}) }),
    });
  },

  async listBans(spaceId: string): Promise<SpaceBan[]> {
    const res = await apiFetch<{ bans: SpaceBan[] }>(`/api/spaces/spaces/${spaceId}/bans`);
    return res.bans || [];
  },

  async unbanMember(spaceId: string, userId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/bans/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
  },

  async listRoles(spaceId: string): Promise<SpaceRole[]> {
    const res = await apiFetch<{ roles: SpaceRole[] }>(`/api/spaces/spaces/${spaceId}/roles`);
    return res.roles || [];
  },

  async createRole(
    spaceId: string,
    input: { name: string; color?: string | null; permissions?: string; position?: number }
  ): Promise<SpaceRole> {
    const res = await apiFetch<{ role: SpaceRole }>(`/api/spaces/spaces/${spaceId}/roles`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.role;
  },

  async editRole(
    spaceId: string,
    roleId: string,
    input: { name?: string; color?: string | null; permissions?: string; position?: number }
  ): Promise<SpaceRole> {
    const res = await apiFetch<{ role: SpaceRole }>(
      `/api/spaces/spaces/${spaceId}/roles/${roleId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.role;
  },

  async deleteRole(spaceId: string, roleId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/roles/${roleId}`, {
      method: 'DELETE',
    });
  },

  async assignMemberRoles(
    spaceId: string,
    userId: string,
    roleIds: string[]
  ): Promise<SpaceMember> {
    const res = await apiFetch<{ member: SpaceMember }>(
      `/api/spaces/spaces/${spaceId}/members/${encodeURIComponent(userId)}/roles`,
      {
        method: 'PUT',
        body: JSON.stringify({ roleIds }),
      }
    );
    return res.member;
  },

  async createCategory(
    spaceId: string,
    input: { name: string; position?: number }
  ): Promise<SpaceCategory> {
    const res = await apiFetch<{ category: SpaceCategory }>(
      `/api/spaces/spaces/${spaceId}/categories`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.category;
  },

  async editCategory(
    spaceId: string,
    catId: string,
    input: { name?: string; position?: number }
  ): Promise<SpaceCategory> {
    const res = await apiFetch<{ category: SpaceCategory }>(
      `/api/spaces/spaces/${spaceId}/categories/${catId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.category;
  },

  async deleteCategory(spaceId: string, catId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/categories/${catId}`, {
      method: 'DELETE',
    });
  },

  async listChannels(spaceId: string): Promise<SpaceChannel[]> {
    const res = await apiFetch<{ channels: SpaceChannel[] }>(`/api/spaces/spaces/${spaceId}/channels`);
    return res.channels || [];
  },

  async createChannel(
    spaceId: string,
    input: {
      name: string;
      kind: SpaceChannelKind;
      categoryId?: string | null;
      topic?: string | null;
      position?: number;
      slowModeSeconds?: number;
      icon?: string | null;
      iconColor?: string | null;
      permissionOverrides?: ChannelPermissionOverride[];
    }
  ): Promise<SpaceChannel> {
    const res = await apiFetch<{ channel: SpaceChannel }>(`/api/spaces/spaces/${spaceId}/channels`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.channel;
  },

  async editChannel(
    spaceId: string,
    chId: string,
    input: {
      name?: string;
      topic?: string | null;
      categoryId?: string | null;
      position?: number;
      slowModeSeconds?: number;
      icon?: string | null;
      iconColor?: string | null;
      permissionOverrides?: ChannelPermissionOverride[];
    }
  ): Promise<SpaceChannel> {
    const res = await apiFetch<{ channel: SpaceChannel }>(
      `/api/spaces/spaces/${spaceId}/channels/${chId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return res.channel;
  },

  async deleteChannel(spaceId: string, chId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/channels/${chId}`, {
      method: 'DELETE',
    });
  },

  async joinVoiceChannel(spaceId: string, chId: string): Promise<VoiceJoinResponse> {
    return apiFetch<VoiceJoinResponse>(
      `/api/spaces/spaces/${spaceId}/channels/${chId}/voice/join`,
      {
        method: 'POST',
      }
    );
  },

  async getSpacePermissions(spaceId: string, userId: string): Promise<SpacePermissionsResponse> {
    return apiFetch<SpacePermissionsResponse>(
      `/api/spaces/spaces/${spaceId}/permissions/${encodeURIComponent(userId)}`
    );
  },

  async getChannelPermissions(
    spaceId: string,
    chId: string,
    userId: string
  ): Promise<SpacePermissionsResponse> {
    return apiFetch<SpacePermissionsResponse>(
      `/api/spaces/spaces/${spaceId}/channels/${chId}/permissions/${encodeURIComponent(userId)}`
    );
  },

  async muteSpace(spaceId: string, duration: MuteDuration): Promise<void> {
    await apiFetch(`/api/spaces/spaces/${spaceId}/mutes/space`, {
      method: 'POST',
      body: JSON.stringify({ duration }),
    });
  },

  async muteChannel(spaceId: string, chId: string, duration: MuteDuration): Promise<void> {
    await apiFetch(`/api/spaces/spaces/${spaceId}/channels/${chId}/mutes`, {
      method: 'POST',
      body: JSON.stringify({ duration }),
    });
  },

  async getMutes(spaceId: string): Promise<SpaceMutesResponse> {
    return apiFetch<SpaceMutesResponse>(`/api/spaces/spaces/${spaceId}/mutes`);
  },

  async updateMyNickname(spaceId: string, nickname: string | null): Promise<void> {
    await apiFetch(`/api/spaces/spaces/${spaceId}/members/me`, {
      method: 'PATCH',
      body: JSON.stringify({ nickname }),
    });
  },

  async updateMemberNickname(
    spaceId: string,
    userId: string,
    nickname: string | null
  ): Promise<void> {
    await apiFetch(
      `/api/spaces/spaces/${spaceId}/members/${encodeURIComponent(userId)}/nickname`,
      {
        method: 'PATCH',
        body: JSON.stringify({ nickname }),
      }
    );
  },

  async getSpaceUnread(spaceId: string): Promise<SpaceUnreadResponse> {
    return apiFetch<SpaceUnreadResponse>(`/api/spaces/spaces/${spaceId}/unread`);
  },

  async reorderCategories(spaceId: string, order: string[]): Promise<SpaceCategory[]> {
    const res = await apiFetch<{ categories: SpaceCategory[] }>(
      `/api/spaces/spaces/${spaceId}/categories/reorder`,
      {
        method: 'POST',
        body: JSON.stringify({ order }),
      }
    );
    return res.categories || [];
  },

  async reorderChannels(
    spaceId: string,
    catId: string | 'uncategorized',
    order: string[]
  ): Promise<SpaceChannel[]> {
    const res = await apiFetch<{ channels: SpaceChannel[] }>(
      `/api/spaces/spaces/${spaceId}/categories/${encodeURIComponent(catId)}/channels/reorder`,
      {
        method: 'POST',
        body: JSON.stringify({ order }),
      }
    );
    return res.channels || [];
  },

  async getWelcomeScreen(
    spaceId: string
  ): Promise<{ welcomeScreen: WelcomeScreenConfig | null; channels: SpaceChannel[] }> {
    return apiFetch<{ welcomeScreen: WelcomeScreenConfig | null; channels: SpaceChannel[] }>(
      `/api/spaces/spaces/${spaceId}/welcome`
    );
  },

  async updateWelcomeScreen(
    spaceId: string,
    config: WelcomeScreenConfig
  ): Promise<WelcomeScreenConfig> {
    const res = await apiFetch<{ welcomeScreen: WelcomeScreenConfig }>(
      `/api/spaces/spaces/${spaceId}/welcome`,
      {
        method: 'PATCH',
        body: JSON.stringify(config),
      }
    );
    return res.welcomeScreen;
  },

  async leaveVoiceChannel(spaceId: string, chId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/channels/${chId}/voice/leave`, {
      method: 'POST',
    });
  },

  async getVoiceState(spaceId: string, chId: string): Promise<SpaceVoiceStateResponse> {
    return apiFetch<SpaceVoiceStateResponse>(
      `/api/spaces/spaces/${spaceId}/channels/${chId}/voice-state`
    );
  },

  async moderateVoiceParticipant(
    spaceId: string,
    chId: string,
    userId: string,
    patch: { serverMuted?: boolean; serverDeafened?: boolean }
  ): Promise<{ ok: boolean; serverMuted: boolean; serverDeafened: boolean }> {
    return apiFetch(
      `/api/spaces/spaces/${spaceId}/channels/${chId}/voice/participants/${encodeURIComponent(
        userId
      )}/moderate`,
      {
        method: 'POST',
        body: JSON.stringify(patch),
      }
    );
  },

  async updateAfkConfig(
    spaceId: string,
    input: { channelId: string | null; timeoutSeconds: number }
  ): Promise<{ afkChannelId: string | null; afkTimeoutSeconds: number }> {
    return apiFetch(`/api/spaces/spaces/${spaceId}/afk`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async getVoicePreferences(): Promise<VoicePreferences> {
    return apiFetch<VoicePreferences>('/api/spaces/users/me/voice-preferences');
  },

  async updateVoicePreferences(
    patch: Partial<Pick<VoicePreferences, 'pushToTalk' | 'pttKey' | 'afkAutoMove'>>
  ): Promise<VoicePreferences> {
    return apiFetch<VoicePreferences>('/api/spaces/users/me/voice-preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async discoverSpaces(params?: {
    q?: string;
    category?: string;
    limit?: number;
    before?: string;
  }): Promise<{ data: DiscoverSpaceItem[]; hasMore: boolean; nextCursor: string | null }> {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.before) qs.set('before', params.before);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`/api/spaces/spaces/discover${suffix}`);
  },

  async getSpacePreview(spaceId: string): Promise<DiscoverSpaceItem> {
    return apiFetch<DiscoverSpaceItem>(`/api/spaces/spaces/${spaceId}/preview`);
  },

  async requestJoinSpace(spaceId: string): Promise<{
    status: 'joined' | 'already_member' | 'pending';
    joined: boolean;
    alreadyMember: boolean;
    space?: Space;
    request?: { id: string; status: string };
  }> {
    return apiFetch(`/api/spaces/spaces/${spaceId}/request-join`, {
      method: 'POST',
    });
  },

  async listJoinRequests(
    spaceId: string,
    params?: { status?: 'pending' | 'accepted' | 'rejected'; limit?: number; before?: string }
  ): Promise<{ data: SpaceJoinRequest[]; hasMore: boolean; nextCursor: string | null }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.before) qs.set('before', params.before);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`/api/spaces/spaces/${spaceId}/join-requests${suffix}`);
  },

  async approveJoinRequest(spaceId: string, requestId: string): Promise<{ approved: boolean }> {
    return apiFetch(`/api/spaces/spaces/${spaceId}/join-requests/${requestId}/approve`, {
      method: 'POST',
    });
  },

  async rejectJoinRequest(
    spaceId: string,
    requestId: string,
    reason?: string | null
  ): Promise<{ rejected: boolean }> {
    return apiFetch(`/api/spaces/spaces/${spaceId}/join-requests/${requestId}/reject`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
  },

  async getAuditLog(
    spaceId: string,
    params?: { limit?: number; before?: string; actorId?: string; action?: string }
  ): Promise<{ data: SpaceAuditLogEntry[]; hasMore: boolean; nextCursor: string | null }> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.before) qs.set('before', params.before);
    if (params?.actorId) qs.set('actorId', params.actorId);
    if (params?.action && params.action !== 'all') qs.set('action', params.action);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`/api/spaces/spaces/${spaceId}/audit-log${suffix}`);
  },

  async getAnalytics(
    spaceId: string,
    period: '7d' | '30d' | '90d' = '30d'
  ): Promise<SpaceAnalyticsResponse> {
    return apiFetch<SpaceAnalyticsResponse>(
      `/api/spaces/spaces/${spaceId}/analytics?period=${encodeURIComponent(period)}`
    );
  },

  async bulkUpdateRoles(
    spaceId: string,
    input: { userIds: string[]; addRoles?: string[]; removeRoles?: string[] }
  ): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/members/bulk-roles`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getSpaceAssetUploadUrl(
    spaceId: string,
    input: {
      kind: 'icon' | 'banner';
      contentType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
      contentLength?: number;
    }
  ): Promise<{
    uploadUrl: string;
    fields: Record<string, string>;
    objectKey: string;
    expiresAt: string;
    maxBytes: number;
  }> {
    return apiFetch(`/api/spaces/spaces/${spaceId}/assets/upload-url`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async uploadSpaceAsset(
    spaceId: string,
    kind: 'icon' | 'banner',
    file: File
  ): Promise<string> {
    const rawMime = (file.type || '').toLowerCase();
    const contentType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' =
      rawMime === 'image/png' ||
      rawMime === 'image/jpeg' ||
      rawMime === 'image/webp' ||
      rawMime === 'image/gif'
        ? rawMime
        : 'image/png';
    const slot = await this.getSpaceAssetUploadUrl(spaceId, {
      kind,
      contentType,
      contentLength: file.size || 1024,
    });
    const form = new FormData();
    Object.entries(slot.fields).forEach(([k, v]) => form.append(k, v));
    form.append('file', file);
    const up = await fetch(normalizeStorageUrl(slot.uploadUrl), {
      method: 'POST',
      body: form,
    });
    if (!up.ok && up.status !== 204) {
      throw new Error(`Upload failed (${up.status})`);
    }
    return slot.objectKey;
  },

  async getEmojiUploadUrl(
    spaceId: string,
    input: { contentType: 'image/png' | 'image/gif'; contentLength?: number }
  ): Promise<{
    uploadUrl: string;
    fields: Record<string, string>;
    objectKey: string;
    expiresAt: string;
    maxBytes: number;
  }> {
    return apiFetch(`/api/spaces/spaces/${spaceId}/emojis/upload-url`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async confirmEmoji(
    spaceId: string,
    input: { name: string; objectKey: string }
  ): Promise<SpaceCustomEmoji> {
    const res = await apiFetch<{ emoji: SpaceCustomEmoji }>(
      `/api/spaces/spaces/${spaceId}/emojis/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.emoji;
  },

  async deleteEmoji(spaceId: string, emojiId: string): Promise<void> {
    await apiFetch<void>(`/api/spaces/spaces/${spaceId}/emojis/${emojiId}/delete`, {
      method: 'POST',
    });
  },

  async listEmojis(spaceId: string): Promise<SpaceCustomEmoji[]> {
    const res = await apiFetch<{ emojis: SpaceCustomEmoji[] }>(
      `/api/spaces/spaces/${spaceId}/emojis`
    );
    return res.emojis || [];
  },

  async getOpenSpace(spaceId: string): Promise<OpenSpaceDetail> {
    const res = await fetch(`/api/spaces/spaces/${encodeURIComponent(spaceId)}/open`, {
      credentials: 'include',
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(
        errData?.error?.message || errData?.message || `Failed to load community (${res.status})`
      );
    }
    return res.json();
  },

  async getOpenChannelMessages(
    spaceId: string,
    channelId: string,
    params?: { limit?: number; before?: string }
  ): Promise<{ data: OpenChannelMessage[]; hasMore: boolean; nextCursor: string | null }> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.before) qs.set('before', params.before);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(
      `/api/spaces/spaces/${encodeURIComponent(spaceId)}/open/channels/${encodeURIComponent(channelId)}/messages${suffix}`,
      { credentials: 'include' }
    );
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(
        errData?.error?.message || errData?.message || `Failed to load messages (${res.status})`
      );
    }
    return res.json();
  },

  async getActiveFriendsInVoice(userIds: string[]): Promise<{ active: ActiveFriendVoice[] }> {
    if (!userIds.length) return { active: [] };
    return apiFetch('/api/spaces/voice/active-friends', {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    });
  },
};

export interface ActiveFriendVoice {
  userId: string;
  isCommonSpace: boolean;
  canJoin: boolean;
  spaceId: string | null;
  spaceName: string | null;
  spaceIconUrl: string | null;
  channelId: string | null;
  channelName: string | null;
  muted: boolean;
  deafened: boolean;
  joinedAt?: string;
  totalCount?: number;
  others?: Array<{
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
  }>;
}
