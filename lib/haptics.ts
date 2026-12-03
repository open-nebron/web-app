export type HapticStyle = 'light' | 'medium' | 'success';

const PATTERNS: Record<HapticStyle, number | number[]> = {
  light: 10,
  medium: 18,
  success: [12, 24, 14],
};

/**
 * Triggers a subtle tactile vibration via the Vibration API when supported
 * (gracefully no-ops on desktop and iOS Safari).
 */
export function triggerHaptic(style: HapticStyle = 'light'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(PATTERNS[style]);
  } catch {
    // Ignore vibration restrictions or unsupported environments
  }
}
