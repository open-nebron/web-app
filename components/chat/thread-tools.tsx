'use client';
import { useState } from 'react';
import { create } from 'zustand';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useAuthStore } from '@/lib/auth-store';
import type { ChatMessage, Conversation } from '@/lib/chat-types';
import { LazyAttachment } from './MessageRichBody';

const patterns = {
  Plain: 'none',
  Dots: 'radial-gradient(currentColor 0.6px, transparent 1px)',
  Lines: 'repeating-linear-gradient(135deg, currentColor 0 1px, transparent 1px 16px)',
  Grid: 'linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg,currentColor 1px,transparent 1px)',
};
export const useMini = create<{ thread?: Conversation; owner?: string }>(() => ({}));
const usePattern = create<Record<string, string>>(() => ({}));
function useWallpaper(id: string) {
  const owner = useAuthStore((s) => s.user?.userId);
  const key = 'wallpaper:' + owner + ':' + id;
  const name = usePattern((s) => s[key]);
  let value = name;
  try {
    value ||= localStorage.getItem(key) || 'Plain';
  } catch {}
  return {
    pattern: patterns[value as keyof typeof patterns],
    change(next: string) {
      usePattern.setState({ [key]: next });
      try {
        localStorage.setItem(key, next);
      } catch {}
    },
  };
}
export function Wallpaper({ id }: { id: string }) {
  const { pattern } = useWallpaper(id);
  return (
    <div
      aria-hidden
      className="absolute inset-0 pointer-events-none opacity-[0.075]"
      style={{ backgroundImage: pattern, backgroundSize: '22px 22px' }}
    />
  );
}
export function SharedGallery({
  id,
  messages,
  open,
  close,
}: {
  id: string;
  messages: ChatMessage[];
  open: boolean;
  close: () => void;
}) {
  const [tab, setTab] = useState('Media');
  const { pattern, change } = useWallpaper(id);
  if (!open) return null;
  const items = messages
    .filter((m) => !m.deleted)
    .slice()
    .reverse()
    .flatMap((m) => {
      if (tab === 'Links')
        return (m.body?.match(/https?:\/\/[^\s<>]+/gi) ?? []).map((url, i) => (
          <a
            key={m.id + i}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="block break-all rounded-xl bg-muted p-3 text-sm underline"
          >
            {url}
          </a>
        ));
      if (!m.fileKey || /^(image|video)\//.test(m.mimeType || '') !== (tab === 'Media')) return [];
      return [<LazyAttachment key={m.id} message={m} />];
    });
  return (
    <Dialog open onOpenChange={(v) => !v && close()}>
      <DialogContent className="max-h-[85dvh] flex flex-col">
        <DialogTitle>Shared in this chat</DialogTitle>
        <div className="flex gap-1">
          {['Media', 'Files', 'Links', 'Wallpaper'].map((t) => (
            <button
              key={t}
              className="rounded-full px-3 py-2 text-xs aria-pressed:bg-muted"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === 'Wallpaper' ? (
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(patterns).map(([name, style]) => (
              <button
                key={name}
                aria-pressed={pattern === style}
                onClick={() => change(name)}
                className="rounded-xl border p-3 text-sm aria-pressed:border-foreground"
              >
                <span
                  className="mb-2 block h-16 opacity-30"
                  style={{ backgroundImage: style, backgroundSize: '22px 22px' }}
                />
                {name}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3 overflow-auto">
            {items.length ? (
              items
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No matches in loaded messages
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
