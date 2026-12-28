'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

interface AudioPlayerProps {
  src: string;
  filename?: string;
}

const BAR_COUNT = 32;
const DEFAULT_PEAKS = Array.from({ length: BAR_COUNT }, (_, i) =>
  0.25 + 0.55 * Math.abs(Math.sin((i + 1) * 0.65))
);
const SPEED_STEPS = [1, 1.5, 2] as const;

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function AudioPlayer({ src }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [peaks, setPeaks] = useState(DEFAULT_PEAKS);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!started || !src.startsWith('blob:') || !window.AudioContext) return;
    const controller = new AbortController();
    const context = new AudioContext();
    void fetch(src, { signal: controller.signal }).then(r => r.blob()).then(async blob => {
      if (blob.size > 5_000_000 || controller.signal.aborted) return;
      const buffer = await context.decodeAudioData(await blob.arrayBuffer());
      if (controller.signal.aborted) return;
      const data = buffer.getChannelData(0);
      const step = Math.floor(data.length / BAR_COUNT);
      const values = DEFAULT_PEAKS.map((_, i) => {
        let peak = 0;
        for (let j = i*step; j < (i+1)*step; j += 8) peak = Math.max(peak, Math.abs(data[j]));
        return peak;
      });
      const max = Math.max(0.01, ...values);
      setPeaks(values.map(v => Math.max(0.1, v/max)));
    }).catch(() => {}).finally(() => context.close().catch(() => {}));
    return () => controller.abort();
  }, [started, src]);

  const speed = SPEED_STEPS[speedIndex] ?? 1;

  // Avoid fetching and decoding every voice note on mount (stalls chat switching and hits AudioContext limits).
  // Waveform peaks remain instant via DEFAULT_PEAKS; audio streams lazily on Play.

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = speed;
      setStarted(true);
      void audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const handleSeek = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const target = Math.max(0, Math.min(duration, ratio * duration));
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const cycleSpeed = () => {
    setSpeedIndex((prev) => (prev + 1) % SPEED_STEPS.length);
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-background/80 px-3 py-2 w-72 max-w-full">
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
        className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 hover:opacity-90"
      >
        {isPlaying ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Play className="w-4 h-4 ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-0.5 h-7">
          {peaks.map((peak, idx) => {
            const barRatio = (idx + 1) / peaks.length;
            const active = barRatio <= progress;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSeek(idx / peaks.length)}
                aria-label={`Seek to ${Math.round((idx / peaks.length) * 100)}%`}
                className="flex-1 h-full flex items-center justify-center group"
              >
                <span
                  className={`w-full rounded-full transition-colors ${
                    active
                      ? 'bg-primary'
                      : 'bg-muted-foreground/35 group-hover:bg-muted-foreground/60'
                  }`}
                  style={{ height: `${Math.round(peak * 100)}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-0.5">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={cycleSpeed}
        aria-label="Playback speed"
        className="px-1.5 py-0.5 rounded border border-border text-[11px] font-semibold text-foreground hover:bg-muted shrink-0"
      >
        {speed}x
      </button>
    </div>
  );
}
