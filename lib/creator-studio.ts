import type { UserProfile } from './types';

export type CreatorStudioGateReason = 'private' | 'disabled';

export interface CreatorStudioGateProfile {
  enableCreatorStudio?: boolean | null;
  isPrivate?: boolean | null;
}

/**
 * Creator Studio is available only for public accounts that explicitly opted in.
 */
export function canAccessCreatorStudio(
  profile: CreatorStudioGateProfile | null | undefined
): boolean {
  if (!profile) return false;
  return profile.enableCreatorStudio === true && profile.isPrivate !== true;
}

/**
 * Returns why Creator Studio is currently blocked for a loaded profile, or null if accessible
 * (or if the profile is still loading).
 */
export function getCreatorStudioGateReason(
  profile: CreatorStudioGateProfile | null | undefined
): CreatorStudioGateReason | null {
  if (!profile) return null;
  if (profile.isPrivate === true) return 'private';
  if (profile.enableCreatorStudio !== true) return 'disabled';
  return null;
}

export function getCreatorStudioGateMessage(reason: CreatorStudioGateReason): string {
  if (reason === 'private') {
    return 'Creator Studio requires a public profile.';
  }
  return 'Enable Creator Studio in settings to access analytics.';
}

/**
 * Detects backend 403 gating errors for Creator Studio endpoints.
 */
export function isCreatorStudioGatedError(
  err: unknown
): { code: 'private_account_no_analytics' | 'creator_studio_disabled'; message: string } | null {
  if (!err || typeof err !== 'object') return null;
  const anyErr = err as {
    status?: number;
    message?: string;
    data?: { error?: { code?: string; message?: string }; code?: string };
  };
  if (anyErr.status !== 403) return null;
  const code = anyErr.data?.error?.code ?? anyErr.data?.code;
  if (code === 'private_account_no_analytics' || code === 'creator_studio_disabled') {
    return {
      code,
      message: anyErr.data?.error?.message || anyErr.message || 'Creator Studio access denied',
    };
  }
  return null;
}

/**
 * Computes optimistic next profile state when toggling Creator Studio.
 */
export function applyCreatorStudioToggle(
  profile: UserProfile,
  enableCreatorStudio: boolean
): UserProfile {
  return {
    ...profile,
    enableCreatorStudio,
  };
}
