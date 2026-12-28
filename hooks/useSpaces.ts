'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  spacesApi,
  type ChannelPermissionOverride,
  type MuteDuration,
  type Space,
  type SpaceChannelKind,
  type SpaceTemplateId,
  type SpaceVisibility,
  type WelcomeScreenConfig,
} from '@/lib/spaces-api';
import { useAuthStore } from '@/lib/auth-store';

export const spacesQueryKeys = {
  mySpaces: ['spaces', 'mine'] as const,
  detail: (spaceId: string) => ['spaces', 'detail', spaceId] as const,
  members: (spaceId: string) => ['spaces', 'members', spaceId] as const,
  roles: (spaceId: string) => ['spaces', 'roles', spaceId] as const,
  invites: (spaceId: string) => ['spaces', 'invites', spaceId] as const,
  bans: (spaceId: string) => ['spaces', 'bans', spaceId] as const,
  mutes: (spaceId: string) => ['spaces', 'mutes', spaceId] as const,
  unread: (spaceId: string) => ['spaces', 'unread', spaceId] as const,
  welcome: (spaceId: string) => ['spaces', 'welcome', spaceId] as const,
  voiceState: (spaceId: string, chId: string) => ['spaces', 'voice-state', spaceId, chId] as const,
  voicePrefs: ['spaces', 'voice-prefs'] as const,
  discover: (q?: string, category?: string) => ['spaces', 'discover', q || '', category || ''] as const,
  preview: (spaceId: string) => ['spaces', 'preview', spaceId] as const,
  joinRequests: (spaceId: string, status?: string) =>
    ['spaces', 'join-requests', spaceId, status || 'pending'] as const,
  auditLog: (spaceId: string, action?: string, actorId?: string) =>
    ['spaces', 'audit-log', spaceId, action || '', actorId || ''] as const,
  analytics: (spaceId: string, period: string) => ['spaces', 'analytics', spaceId, period] as const,
  emojis: (spaceId: string) => ['spaces', 'emojis', spaceId] as const,
  channelPermissions: (spaceId: string, chId: string, userId: string) =>
    ['spaces', 'channel-perms', spaceId, chId, userId] as const,
};

export function useMySpaces() {
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.userId);
  const cacheKey = userId ? `nebron:my-spaces-cache:${userId}` : null;

  return useQuery<Space[]>({
    queryKey: spacesQueryKeys.mySpaces,
    initialData: () => {
      if (!cacheKey || typeof window === 'undefined') return undefined;
      try {
        const raw = localStorage.getItem(cacheKey);
        if (!raw) return undefined;
        const parsed = JSON.parse(raw) as Space[];
        return Array.isArray(parsed) && parsed.length > 0 ? parsed : undefined;
      } catch {
        return undefined;
      }
    },
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const spaces = await spacesApi.listMySpaces();
      if (cacheKey && typeof window !== 'undefined') {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(spaces));
        } catch {
          // ignore quota errors
        }
      }
      return spaces;
    },
    enabled: status === 'authenticated',
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function spaceDetailOptions(spaceId: string) {
  const cacheKey = spaceId ? `nebron:space-detail-cache:${spaceId}` : null;

  type SpaceDetailData = Awaited<ReturnType<typeof spacesApi.getSpaceDetail>>;
  return {
    queryKey: spacesQueryKeys.detail(spaceId),
    initialData: () => {
      if (!cacheKey || typeof window === 'undefined') return undefined;
      try {
        const raw = localStorage.getItem(cacheKey);
        if (!raw) return undefined;
        return JSON.parse(raw) as SpaceDetailData;
      } catch {
        return undefined;
      }
    },
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const detail = await spacesApi.getSpaceDetail(spaceId);
      if (cacheKey && typeof window !== 'undefined') {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(detail));
        } catch {
          // ignore quota errors
        }
      }
      return detail;
    },
    staleTime: 2 * 60 * 1000,
    gcTime: 20 * 60 * 1000,
  };
}

export function useSpaceDetail(spaceId: string | undefined) {
  return useQuery({
    ...spaceDetailOptions(spaceId || ''),
    enabled: Boolean(spaceId),
    refetchOnWindowFocus: false,
  });
}

export function useSpaceMembers(spaceId: string | undefined) {
  return useQuery({
    queryKey: spacesQueryKeys.members(spaceId || ''),
    queryFn: () => spacesApi.listMembers(spaceId!, { limit: 100 }),
    enabled: Boolean(spaceId),
    staleTime: 2 * 60 * 1000,
    gcTime: 20 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useSpaceRoles(spaceId: string | undefined) {
  return useQuery({
    queryKey: spacesQueryKeys.roles(spaceId || ''),
    queryFn: () => spacesApi.listRoles(spaceId!),
    enabled: Boolean(spaceId),
    staleTime: 5 * 60 * 1000,
    gcTime: 20 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useSpaceInvites(spaceId: string | undefined, enabled: boolean = true) {
  return useQuery({
    queryKey: spacesQueryKeys.invites(spaceId || ''),
    queryFn: () => spacesApi.listInvites(spaceId!),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useSpaceBans(spaceId: string | undefined, enabled: boolean = true) {
  return useQuery({
    queryKey: spacesQueryKeys.bans(spaceId || ''),
    queryFn: () => spacesApi.listBans(spaceId!),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useChannelPermissions(
  spaceId: string | undefined,
  channelId: string | undefined,
  userId: string | undefined
) {
  return useQuery({
    queryKey: spacesQueryKeys.channelPermissions(spaceId || '', channelId || '', userId || ''),
    queryFn: () => spacesApi.getChannelPermissions(spaceId!, channelId!, userId!),
    enabled: Boolean(spaceId && channelId && userId),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
}

export function useCreateSpace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name: string;
      description?: string | null;
      visibility?: SpaceVisibility;
      category?: string | null;
    }) => spacesApi.createSpace(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
    },
  });
}

export function useEditSpace(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name?: string;
      description?: string | null;
      iconKey?: string | null;
      bannerKey?: string | null;
      visibility?: SpaceVisibility;
      category?: string | null;
    }) => spacesApi.editSpace(spaceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useDeleteSpace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (spaceId: string) => spacesApi.deleteSpace(spaceId),
    onSuccess: (_data, spaceId) => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
      queryClient.removeQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useJoinInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => spacesApi.joinViaInvite(code),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(res.space.id) });
    },
  });
}

export function useCreateCategory(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; position?: number }) =>
      spacesApi.createCategory(spaceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useEditCategory(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ catId, ...input }: { catId: string; name?: string; position?: number }) =>
      spacesApi.editCategory(spaceId, catId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useDeleteCategory(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (catId: string) => spacesApi.deleteCategory(spaceId, catId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useCreateChannel(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name: string;
      kind: SpaceChannelKind;
      categoryId?: string | null;
      topic?: string | null;
      position?: number;
      slowModeSeconds?: number;
      icon?: string | null;
      iconColor?: string | null;
      permissionOverrides?: ChannelPermissionOverride[];
    }) => spacesApi.createChannel(spaceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useEditChannel(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      chId,
      ...input
    }: {
      chId: string;
      name?: string;
      topic?: string | null;
      categoryId?: string | null;
      position?: number;
      slowModeSeconds?: number;
      icon?: string | null;
      iconColor?: string | null;
      permissionOverrides?: ChannelPermissionOverride[];
    }) => spacesApi.editChannel(spaceId, chId, input),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({
        queryKey: ['spaces', 'channel-perms', spaceId, vars.chId],
      });
    },
  });
}

export function useDeleteChannel(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (chId: string) => spacesApi.deleteChannel(spaceId, chId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useCreateRole(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name: string;
      color?: string | null;
      permissions?: string;
      position?: number;
    }) => spacesApi.createRole(spaceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.roles(spaceId) });
    },
  });
}

export function useEditRole(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      roleId,
      ...input
    }: {
      roleId: string;
      name?: string;
      color?: string | null;
      permissions?: string;
      position?: number;
    }) => spacesApi.editRole(spaceId, roleId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.roles(spaceId) });
      queryClient.invalidateQueries({ queryKey: ['spaces', 'channel-perms', spaceId] });
    },
  });
}

export function useDeleteRole(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => spacesApi.deleteRole(spaceId, roleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.roles(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
      queryClient.invalidateQueries({ queryKey: ['spaces', 'channel-perms', spaceId] });
    },
  });
}

export function useAssignMemberRoles(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleIds }: { userId: string; roleIds: string[] }) =>
      spacesApi.assignMemberRoles(spaceId, userId, roleIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: ['spaces', 'channel-perms', spaceId] });
    },
  });
}

export function useKickMember(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => spacesApi.kickMember(spaceId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
    },
  });
}

export function useBanMember(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason?: string | null }) =>
      spacesApi.banMember(spaceId, userId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.bans(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
    },
  });
}

export function useUnbanMember(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => spacesApi.unbanMember(spaceId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.bans(spaceId) });
    },
  });
}

export function useSpaceMutes(spaceId: string | undefined) {
  return useQuery({
    queryKey: spacesQueryKeys.mutes(spaceId || ''),
    queryFn: () => spacesApi.getMutes(spaceId!),
    enabled: Boolean(spaceId),
    staleTime: 15 * 1000,
  });
}

export function useSpaceUnread(spaceId: string | undefined) {
  return useQuery({
    queryKey: spacesQueryKeys.unread(spaceId || ''),
    queryFn: () => spacesApi.getSpaceUnread(spaceId!),
    enabled: Boolean(spaceId),
    refetchOnMount: 'always',
    refetchInterval: 60 * 1000,
  });
}

export function useMuteSpace(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (duration: MuteDuration) => spacesApi.muteSpace(spaceId, duration),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mutes(spaceId) });
    },
  });
}

export function useMuteChannel(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ channelId, duration }: { channelId: string; duration: MuteDuration }) =>
      spacesApi.muteChannel(spaceId, channelId, duration),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mutes(spaceId) });
    },
  });
}

export function useUpdateMyNickname(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (nickname: string | null) => spacesApi.updateMyNickname(spaceId, nickname),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
    },
  });
}

export function useUpdateMemberNickname(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, nickname }: { userId: string; nickname: string | null }) =>
      spacesApi.updateMemberNickname(spaceId, userId, nickname),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
    },
  });
}

export function useReorderCategories(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (order: string[]) => spacesApi.reorderCategories(spaceId, order),
    onSuccess: (categories) => {
      queryClient.setQueryData(spacesQueryKeys.detail(spaceId), (prev: any) =>
        prev ? { ...prev, categories } : prev
      );
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useReorderChannels(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ catId, order }: { catId: string | 'uncategorized'; order: string[] }) =>
      spacesApi.reorderChannels(spaceId, catId, order),
    onSuccess: (channels) => {
      queryClient.setQueryData(spacesQueryKeys.detail(spaceId), (prev: any) =>
        prev ? { ...prev, channels } : prev
      );
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useWelcomeScreen(spaceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: spacesQueryKeys.welcome(spaceId || ''),
    queryFn: () => spacesApi.getWelcomeScreen(spaceId!),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 60 * 1000,
  });
}

export function useUpdateWelcomeScreen(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (config: WelcomeScreenConfig) => spacesApi.updateWelcomeScreen(spaceId, config),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.welcome(spaceId) });
    },
  });
}

export function useVoiceState(spaceId: string | undefined, chId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: spacesQueryKeys.voiceState(spaceId || '', chId || ''),
    queryFn: () => spacesApi.getVoiceState(spaceId!, chId!),
    enabled: Boolean(spaceId) && Boolean(chId) && enabled,
    staleTime: 20 * 1000,
    refetchInterval: 45 * 1000,
  });
}

export function useModerateVoiceParticipant(spaceId: string, chId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      serverMuted,
      serverDeafened,
    }: {
      userId: string;
      serverMuted?: boolean;
      serverDeafened?: boolean;
    }) => spacesApi.moderateVoiceParticipant(spaceId, chId, userId, { serverMuted, serverDeafened }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.voiceState(spaceId, chId) });
    },
  });
}

export function useUpdateAfkConfig(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { channelId: string | null; timeoutSeconds: number }) =>
      spacesApi.updateAfkConfig(spaceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useVoicePreferences() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: spacesQueryKeys.voicePrefs,
    queryFn: () => spacesApi.getVoicePreferences(),
    enabled: status === 'authenticated',
    staleTime: 60 * 1000,
  });
}

export function useUpdateVoicePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: { pushToTalk?: boolean; pttKey?: string; afkAutoMove?: boolean }) =>
      spacesApi.updateVoicePreferences(patch),
    onSuccess: (prefs) => {
      queryClient.setQueryData(spacesQueryKeys.voicePrefs, prefs);
    },
  });
}

export function useCreateFromTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      templateId: SpaceTemplateId;
      name: string;
      description?: string | null;
      visibility?: SpaceVisibility;
    }) => spacesApi.createFromTemplate(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
    },
  });
}

export function useDiscoverSpaces(params: { q?: string; category?: string }) {
  return useQuery({
    queryKey: spacesQueryKeys.discover(params.q, params.category),
    queryFn: () => spacesApi.discoverSpaces({ ...params, limit: 24 }),
    staleTime: 20 * 1000,
  });
}

export function useRequestJoinSpace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (spaceId: string) => spacesApi.requestJoinSpace(spaceId),
    onSuccess: (_, spaceId) => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mySpaces });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.preview(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: ['spaces', 'discover'] });
    },
  });
}

export function useSpaceJoinRequests(
  spaceId: string | undefined,
  status: 'pending' | 'accepted' | 'rejected' = 'pending',
  enabled = true
) {
  return useQuery({
    queryKey: spacesQueryKeys.joinRequests(spaceId || '', status),
    queryFn: () => spacesApi.listJoinRequests(spaceId!, { status }),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 10 * 1000,
  });
}

export function useApproveJoinRequest(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => spacesApi.approveJoinRequest(spaceId, requestId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['spaces', 'join-requests', spaceId] });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
    },
  });
}

export function useRejectJoinRequest(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, reason }: { requestId: string; reason?: string | null }) =>
      spacesApi.rejectJoinRequest(spaceId, requestId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['spaces', 'join-requests', spaceId] });
    },
  });
}

export function useSpaceAuditLog(
  spaceId: string | undefined,
  filters: { action?: string; actorId?: string },
  enabled = true
) {
  return useQuery({
    queryKey: spacesQueryKeys.auditLog(spaceId || '', filters.action, filters.actorId),
    queryFn: () => spacesApi.getAuditLog(spaceId!, { ...filters, limit: 50 }),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 10 * 1000,
  });
}

export function useSpaceAnalytics(
  spaceId: string | undefined,
  period: '7d' | '30d' | '90d',
  enabled = true
) {
  return useQuery({
    queryKey: spacesQueryKeys.analytics(spaceId || '', period),
    queryFn: () => spacesApi.getAnalytics(spaceId!, period),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 30 * 1000,
  });
}

export function useBulkUpdateRoles(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { userIds: string[]; addRoles?: string[]; removeRoles?: string[] }) =>
      spacesApi.bulkUpdateRoles(spaceId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.members(spaceId) });
      queryClient.invalidateQueries({ queryKey: ['spaces', 'audit-log', spaceId] });
    },
  });
}

export function useSpaceEmojis(spaceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: spacesQueryKeys.emojis(spaceId || ''),
    queryFn: () => spacesApi.listEmojis(spaceId!),
    enabled: Boolean(spaceId) && enabled,
    staleTime: 30 * 1000,
  });
}

export function useDeleteSpaceEmoji(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (emojiId: string) => spacesApi.deleteEmoji(spaceId, emojiId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.emojis(spaceId) });
    },
  });
}

export function useSetSpaceEncryption(spaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => spacesApi.setSpaceEncryption(spaceId, enabled),
    onSuccess: (updatedSpace) => {
      queryClient.setQueryData<any>(spacesQueryKeys.detail(spaceId), (old: any) =>
        old ? { ...old, space: updatedSpace } : old
      );
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.detail(spaceId) });
      queryClient.invalidateQueries({ queryKey: ['spaces', 'audit-log', spaceId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
}
