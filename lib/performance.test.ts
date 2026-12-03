import { describe, expect, it, vi } from 'vitest';
import { throttle16ms, canOptimizeImageSrc } from './performance';
import { triggerHaptic } from './haptics';

describe('Stage 6 cross-cutting utilities', () => {
  it('throttles rapid scroll callbacks to 16ms intervals', async () => {
    const spy = vi.fn();
    const throttled = throttle16ms(spy);
    throttled();
    throttled();
    throttled();
    expect(spy).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 25));
    expect(spy).toHaveBeenCalledTimes(2);
    throttled.cancel();
  });

  it('safely triggers navigator.vibrate when supported', () => {
    const vibrateMock = vi.fn();
    Object.defineProperty(globalThis.navigator, 'vibrate', {
      value: vibrateMock,
      configurable: true,
    });
    triggerHaptic('light');
    expect(vibrateMock).toHaveBeenCalledWith(10);
  });

  it('distinguishes local optimizable URLs from data/blob/external URLs', () => {
    expect(canOptimizeImageSrc('/api/core/uploads/a.jpg')).toBe(true);
    expect(canOptimizeImageSrc('http://localhost:9000/nebron/a.jpg')).toBe(true);
    expect(canOptimizeImageSrc('blob:http://localhost:3000/123')).toBe(false);
    expect(canOptimizeImageSrc('data:image/png;base64,abc')).toBe(false);
    expect(canOptimizeImageSrc('https://media.giphy.com/media/xyz.gif')).toBe(false);
  });
});
