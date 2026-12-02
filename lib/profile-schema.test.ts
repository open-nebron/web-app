import { describe, it, expect } from 'vitest';
import { profileEditSchema } from './schemas';

describe('profileEditSchema link validation', () => {
  const base = {
    username: 'alex_smith',
    language: 'en',
    theme: 'system' as const,
  };

  it('accepts empty or valid https:// profile links', () => {
    expect(profileEditSchema.safeParse({ ...base, link: '' }).success).toBe(true);
    expect(profileEditSchema.safeParse({ ...base, link: null }).success).toBe(true);
    expect(profileEditSchema.safeParse({ ...base, link: 'https://nebron.app' }).success).toBe(true);
  });

  it('rejects invalid URLs or unsafe schemes', () => {
    expect(profileEditSchema.safeParse({ ...base, link: 'javascript:alert(1)' }).success).toBe(false);
    expect(profileEditSchema.safeParse({ ...base, link: 'not-a-url' }).success).toBe(false);
  });
});
