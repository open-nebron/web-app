'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Send, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';

interface VoiceNoteRecorderProps {
  onSend: (file: File) => Promise<void>;
  disabled?: boolean;
  onRecordingChange?: (recording: boolean) => void;
}

const BAR_COUNT = 22;

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4',
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(c)) {
      return c;
    }
  }
  return 'audio/webm';
}

export function VoiceNoteRecorder({
  onSend,
  disabled,
  onRecordingChange,
}: VoiceNoteRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.18));

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cancelledRef = useRef(false);
  const mimeRef = useRef<string>('audio/webm');

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      cleanup();
    };
  }, [cleanup]);

  const startRecording = async () => {
    if (disabled || recording || sending) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast({
        title: 'Microphone unavailable',
        description: 'Your browser does not support audio recording.',
        variant: 'destructive',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      cancelledRef.current = false;
      chunksRef.current = [];
      const chosenMime = pickAudioMimeType();
      mimeRef.current = chosenMime;

      const recorder = new MediaRecorder(stream, { mimeType: chosenMime });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelledRef.current;
        const rawChunks = chunksRef.current;
        chunksRef.current = [];
        cleanup();
        setRecording(false);
        onRecordingChange?.(false);

        if (wasCancelled || rawChunks.length === 0) {
          setElapsed(0);
          return;
        }

        const baseMime = mimeRef.current.split(';')[0]!.trim().toLowerCase();
        const ext = baseMime.includes('mp4')
          ? 'm4a'
          : baseMime.includes('ogg')
            ? 'ogg'
            : 'webm';
        const blob = new Blob(rawChunks, { type: baseMime });
        if (blob.size < 256) {
          setElapsed(0);
          return;
        }
        const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
          type: baseMime,
        });
        setSending(true);
        try {
          await onSend(file);
        } catch (err) {
          toast({
            title: 'Voice note failed',
            description: err instanceof Error ? err.message : 'Could not send voice note.',
            variant: 'destructive',
          });
        } finally {
          setSending(false);
          setElapsed(0);
        }
      };

      recorder.start(200);
      setRecording(true);
      setElapsed(0);
      onRecordingChange?.(true);

      const startedAt = Date.now();
      timerRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);

      // Live audio waveform analyser
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        let lastSample = 0;
        const tick = (now: number) => {
          if (cancelledRef.current || !audioCtxRef.current) return;
          if (now - lastSample > 80) {
            lastSample = now;
            analyser.getByteFrequencyData(data);
            const avg =
              data.reduce((sum, v) => sum + v, 0) / Math.max(1, data.length) / 255;
            const norm = Math.min(1, Math.max(0.14, avg * 2.2));
            setLevels((prev) => [...prev.slice(1), norm]);
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }
    } catch {
      cleanup();
      toast({
        title: 'Microphone blocked',
        description: 'Allow microphone permission to record voice notes.',
        variant: 'destructive',
      });
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      cleanup();
      setRecording(false);
      setElapsed(0);
      onRecordingChange?.(false);
    }
  };

  const sendRecording = () => {
    cancelledRef.current = false;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  if (sending) {
    return (
      <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>Sending voice note…</span>
      </div>
    );
  }

  if (recording) {
    return (
      <div className="flex-1 flex items-center gap-2.5 bg-red-500/10 border border-red-500/25 rounded-full px-3 py-1 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
        <span className="font-mono text-xs font-semibold text-red-400 w-10 shrink-0">
          {formatElapsed(elapsed)}
        </span>
        <div className="flex-1 flex items-center gap-0.5 h-6 min-w-0 overflow-hidden">
          {levels.map((lvl, idx) => (
            <span
              key={idx}
              className="flex-1 rounded-full bg-red-400/85 transition-[height] duration-75"
              style={{ height: `${Math.round(lvl * 100)}%`, minWidth: 2 }}
            />
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={cancelRecording}
          className="h-7 w-7 rounded-full text-zinc-400 hover:text-red-400 hover:bg-red-500/10 shrink-0"
          aria-label="Cancel recording"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
        <Button
          type="button"
          size="icon"
          onClick={sendRecording}
          className="h-7 w-7 rounded-full bg-red-500 hover:bg-red-600 text-white shrink-0"
          aria-label="Send voice note"
        >
          <Send className="w-3.5 h-3.5" />
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      disabled={disabled}
      onClick={() => void startRecording()}
      className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground shrink-0 mb-0.5"
      aria-label="Record voice note"
      title="Record voice note"
      data-testid="composer-voice-note-btn"
    >
      <Mic className="w-4 h-4" />
    </Button>
  );
}
