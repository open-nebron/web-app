import { describe, it, expect } from 'vitest';
import {
  clearDismissedReasonLabels,
  dismissReasonLabel,
  formatAdminScoreBreakdown,
  getScoreBreakdownEntries,
  isReasonLabelDismissed,
  type StorageLike,
} from './rec-ui-prefs';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe('rec-ui-prefs (REC2-5)', () => {
  it('persists dismissed reason label across simulated page reloads', () => {
    const storage = createMemoryStorage();
    expect(isReasonLabelDismissed('post_123', storage)).toBe(false);

    dismissReasonLabel('post_123', storage);
    expect(isReasonLabelDismissed('post_123', storage)).toBe(true);
    expect(isReasonLabelDismissed('post_456', storage)).toBe(false);

    clearDismissedReasonLabels(storage);
    expect(isReasonLabelDismissed('post_123', storage)).toBe(false);
  });

  it('exposes scoreBreakdown entries and formatted summary only for admins', () => {
    const breakdown = {
      velocity: 0.412,
      quality: 0.95,
      affinity: 0.6,
      recency: 0.84,
      exploration: 0,
    };

    expect(getScoreBreakdownEntries(breakdown, false)).toBeNull();
    expect(formatAdminScoreBreakdown(breakdown, false)).toBeNull();
    expect(getScoreBreakdownEntries(breakdown, undefined)).toBeNull();

    const entries = getScoreBreakdownEntries(breakdown, true);
    expect(entries).not.toBeNull();
    expect(entries).toHaveLength(5);
    expect(entries![0]).toEqual({ key: 'velocity', label: 'Velocity', value: 0.412 });

    const summary = formatAdminScoreBreakdown(breakdown, true);
    expect(summary).toContain('Velocity: 0.41');
    expect(summary).toContain('Affinity: 0.60');
  });
});
