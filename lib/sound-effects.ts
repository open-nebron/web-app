'use client';

export type SoundEffectId =
  | 'call_connect'
  | 'call_end'
  | 'vc_join'
  | 'vc_leave'
  | 'screen_share_on'
  | 'screen_share_off'
  | 'mute'
  | 'unmute'
  | 'message_receive';

type ToneSpec = {
  freqs: number[];
  duration: number;
  gain: number;
  delay?: number;
};

const SOUND_PATTERNS: Record<SoundEffectId, ToneSpec[]> = {
  call_connect: [
    { freqs: [523.25], duration: 0.12, gain: 0.4, delay: 0 },
    { freqs: [783.99], duration: 0.18, gain: 0.42, delay: 0.12 },
  ],
  call_end: [
    { freqs: [659.25], duration: 0.12, gain: 0.38, delay: 0 },
    { freqs: [440.0], duration: 0.18, gain: 0.36, delay: 0.13 },
  ],
  vc_join: [
    { freqs: [587.33], duration: 0.09, gain: 0.4, delay: 0 },
    { freqs: [880.0], duration: 0.14, gain: 0.42, delay: 0.095 },
  ],
  vc_leave: [
    { freqs: [783.99], duration: 0.09, gain: 0.38, delay: 0 },
    { freqs: [523.25], duration: 0.14, gain: 0.36, delay: 0.095 },
  ],
  screen_share_on: [
    { freqs: [659.25], duration: 0.08, gain: 0.38, delay: 0 },
    { freqs: [987.77], duration: 0.13, gain: 0.4, delay: 0.085 },
  ],
  screen_share_off: [
    { freqs: [987.77], duration: 0.08, gain: 0.36, delay: 0 },
    { freqs: [659.25], duration: 0.13, gain: 0.34, delay: 0.085 },
  ],
  mute: [
    { freqs: [440.0], duration: 0.065, gain: 0.38, delay: 0 },
    { freqs: [293.66], duration: 0.09, gain: 0.36, delay: 0.065 },
  ],
  unmute: [
    { freqs: [293.66], duration: 0.065, gain: 0.38, delay: 0 },
    { freqs: [440.0], duration: 0.09, gain: 0.4, delay: 0.065 },
  ],
  message_receive: [
    { freqs: [880.0], duration: 0.08, gain: 0.38, delay: 0 },
    { freqs: [1318.51], duration: 0.13, gain: 0.34, delay: 0.075 },
  ],
};

class SoundEffectsManager {
  private ctx: AudioContext | null = null;
  private lastPlayed = new Map<SoundEffectId, number>();
  private ringbackTimer: ReturnType<typeof setInterval> | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) return null;
        this.ctx = new AudioContextClass();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  play(id: SoundEffectId, minIntervalMs = 80): void {
    const nowMs = Date.now();
    const prev = this.lastPlayed.get(id) ?? 0;
    if (nowMs - prev < minIntervalMs) return;
    this.lastPlayed.set(id, nowMs);

    const ctx = this.ensureContext();
    if (!ctx) return;

    const specs = SOUND_PATTERNS[id];
    if (!specs) return;

    try {
      const base = ctx.currentTime;
      for (const spec of specs) {
        const start = base + (spec.delay ?? 0);
        const end = start + spec.duration;
        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(0.0001, start);
        gainNode.gain.linearRampToValueAtTime(spec.gain, start + 0.012);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, end);
        gainNode.connect(ctx.destination);

        for (const freq of spec.freqs) {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          osc.connect(gainNode);
          osc.start(start);
          osc.stop(end + 0.02);
        }
      }
    } catch {
      // Ignore Web Audio errors (autoplay policy, missing output device, etc.)
    }
  }

  startRingback(): void {
    if (this.ringbackTimer) return;
    const playBurst = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const start = ctx.currentTime;
        const end = start + 0.75;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.09, start + 0.03);
        gain.gain.setValueAtTime(0.09, end - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        gain.connect(ctx.destination);

        for (const freq of [440, 480]) {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          osc.connect(gain);
          osc.start(start);
          osc.stop(end + 0.02);
        }
      } catch {
        // Ignore
      }
    };
    playBurst();
    this.ringbackTimer = setInterval(playBurst, 2800);
  }

  stopRingback(): void {
    if (this.ringbackTimer) {
      clearInterval(this.ringbackTimer);
      this.ringbackTimer = null;
    }
  }
}

export const soundEffects = new SoundEffectsManager();
