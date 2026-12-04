import type { RecommendationScoreBreakdown } from './types';

export const DISMISSED_REASONS_STORAGE_KEY = 'nebron:rec:dismissedReasons';
const MAX_STORED_DISMISSED_IDS = 200;

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function getDismissedReasonIds(storage?: StorageLike | null): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(DISMISSED_REASONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

export function isReasonLabelDismissed(
  contentId: string,
  storage?: StorageLike | null
): boolean {
  if (!contentId) return false;
  return getDismissedReasonIds(storage).includes(contentId);
}

export function dismissReasonLabel(
  contentId: string,
  storage?: StorageLike | null
): string[] {
  if (!contentId) return getDismissedReasonIds(storage);
  const store = resolveStorage(storage);
  const current = getDismissedReasonIds(store).filter((id) => id !== contentId);
  const next = [...current, contentId].slice(-MAX_STORED_DISMISSED_IDS);
  if (store) {
    try {
      store.setItem(DISMISSED_REASONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function clearDismissedReasonLabels(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(DISMISSED_REASONS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export interface ScoreBreakdownEntry {
  key: keyof RecommendationScoreBreakdown;
  label: string;
  value: number;
}

export function getScoreBreakdownEntries(
  breakdown?: RecommendationScoreBreakdown | null,
  isAdmin?: boolean
): ScoreBreakdownEntry[] | null {
  if (!isAdmin || !breakdown) return null;
  return [
    { key: 'velocity', label: 'Velocity', value: breakdown.velocity },
    { key: 'quality', label: 'Quality', value: breakdown.quality },
    { key: 'affinity', label: 'Affinity', value: breakdown.affinity },
    { key: 'recency', label: 'Recency', value: breakdown.recency },
    { key: 'exploration', label: 'Exploration', value: breakdown.exploration },
  ];
}

export function formatAdminScoreBreakdown(
  breakdown?: RecommendationScoreBreakdown | null,
  isAdmin?: boolean
): string | null {
  const entries = getScoreBreakdownEntries(breakdown, isAdmin);
  if (!entries) return null;
  return entries.map((e) => `${e.label}: ${e.value.toFixed(2)}`).join(' · ');
}
