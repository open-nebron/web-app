import { describe, it, expect } from 'vitest';
import {
  applyCreatorStudioToggle,
  canAccessCreatorStudio,
  getCreatorStudioGateMessage,
  getCreatorStudioGateReason,
  isCreatorStudioGatedError,
} from './creator-studio';
import type { UserProfile } from './types';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    userId: 'u-1',
    username: 'creator_one',
    name: 'Creator One',
    dateOfBirth: null,
    about: null,
    bio: null,
    language: 'en',
    theme: 'system',
    avatarUrl: null,
    bannerUrl: null,
    isPrivate: false,
    enableCreatorStudio: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: null,
    ...overrides,
  };
}

describe('Creator Studio gating helpers (AUTOE2E-2)', () => {
  it('hides Creator Studio in sidebar by default when enableCreatorStudio is false or missing', () => {
    expect(canAccessCreatorStudio(null)).toBe(false);
    expect(canAccessCreatorStudio(undefined)).toBe(false);
    expect(canAccessCreatorStudio(makeProfile({ enableCreatorStudio: false }))).toBe(false);
    expect(canAccessCreatorStudio(makeProfile({ enableCreatorStudio: undefined }))).toBe(false);
  });

  it('shows Creator Studio in sidebar only when enableCreatorStudio=true and account is public', () => {
    expect(
      canAccessCreatorStudio(makeProfile({ enableCreatorStudio: true, isPrivate: false }))
    ).toBe(true);
    expect(
      canAccessCreatorStudio(makeProfile({ enableCreatorStudio: true, isPrivate: undefined }))
    ).toBe(true);
  });

  it('auto-hides Creator Studio when account is private even if enableCreatorStudio=true', () => {
    expect(
      canAccessCreatorStudio(makeProfile({ enableCreatorStudio: true, isPrivate: true }))
    ).toBe(false);
    expect(
      getCreatorStudioGateReason(makeProfile({ enableCreatorStudio: true, isPrivate: true }))
    ).toBe('private');
    expect(getCreatorStudioGateMessage('private')).toBe(
      'Creator Studio requires a public profile.'
    );
  });

  it('returns disabled gate reason and message when public account has not opted in', () => {
    expect(
      getCreatorStudioGateReason(makeProfile({ enableCreatorStudio: false, isPrivate: false }))
    ).toBe('disabled');
    expect(getCreatorStudioGateMessage('disabled')).toBe(
      'Enable Creator Studio in settings to access analytics.'
    );
    expect(getCreatorStudioGateReason(null)).toBeNull();
    expect(
      getCreatorStudioGateReason(makeProfile({ enableCreatorStudio: true, isPrivate: false }))
    ).toBeNull();
  });

  it('applies optimistic toggle updates without altering other profile fields', () => {
    const initial = makeProfile({ enableCreatorStudio: false, isPrivate: false });
    const enabled = applyCreatorStudioToggle(initial, true);
    expect(enabled.enableCreatorStudio).toBe(true);
    expect(enabled.username).toBe('creator_one');
    expect(canAccessCreatorStudio(enabled)).toBe(true);

    const disabled = applyCreatorStudioToggle(enabled, false);
    expect(disabled.enableCreatorStudio).toBe(false);
    expect(canAccessCreatorStudio(disabled)).toBe(false);
  });

  it('identifies backend 403 Creator Studio gating errors', () => {
    expect(
      isCreatorStudioGatedError({
        status: 403,
        data: { error: { code: 'creator_studio_disabled', message: 'Disabled' } },
      })
    ).toEqual({ code: 'creator_studio_disabled', message: 'Disabled' });

    expect(
      isCreatorStudioGatedError({
        status: 403,
        data: { error: { code: 'private_account_no_analytics', message: 'Private' } },
      })
    ).toEqual({ code: 'private_account_no_analytics', message: 'Private' });

    expect(
      isCreatorStudioGatedError({
        status: 403,
        data: { error: { code: 'forbidden', message: 'Not owner' } },
      })
    ).toBeNull();

    expect(isCreatorStudioGatedError(new Error('Network error'))).toBeNull();
  });
});
