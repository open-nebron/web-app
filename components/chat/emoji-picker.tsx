'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SmilePlus } from 'lucide-react';

const RECENT_KEY = 'nebron:recent_emojis';
const DEFAULT_RECENTS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface EmojiItem {
  native?: string;
  id?: string;
  shortcodes?: string;
}

interface CustomEmojiOption {
  id?: string;
  name: string;
  imageUrl: string;
}

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  customEmojis?: CustomEmojiOption[];
  children?: React.ReactNode;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
}

interface PickerComponentProps {
  onEmojiSelect: (emoji: EmojiItem) => void;
  theme?: string;
  previewPosition?: string;
  skinTonePosition?: string;
}

const DynamicPicker = dynamic<PickerComponentProps>(
  async () => {
    const [{ default: Picker }, { default: data }] = await Promise.all([
      import('@emoji-mart/react'),
      import('@emoji-mart/data'),
    ]);
    return function LoadedPicker(props: PickerComponentProps) {
      return <Picker {...props} data={data} />;
    };
  },
  {
    ssr: false,
    loading: () => (
      <div className="w-[300px] sm:w-[352px] h-[340px] p-3 space-y-3">
        <Skeleton className="h-8 w-full rounded-lg" />
        <div className="grid grid-cols-8 gap-2 pt-1">
          {Array.from({ length: 32 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-6 rounded-md" />
          ))}
        </div>
      </div>
    ),
  }
);

export function getRecentEmojis(): string[] {
  if (typeof window === 'undefined') return DEFAULT_RECENTS;
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_RECENTS;
  } catch {
    return DEFAULT_RECENTS;
  }
}

export function saveRecentEmoji(emoji: string): void {
  if (typeof window === 'undefined') return;
  try {
    const list = getRecentEmojis().filter((e) => e !== emoji);
    list.unshift(emoji);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // Ignore storage errors
  }
}

export function EmojiPicker({
  onSelect,
  customEmojis,
  children,
  align = 'center',
  side = 'top',
}: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const [recentEmojis, setRecentEmojis] = useState<string[]>(DEFAULT_RECENTS);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (open) setRecentEmojis(getRecentEmojis());
  }, [open]);

  const handleSelect = (emojiChar: string) => {
    saveRecentEmoji(emojiChar);
    onSelect(emojiChar);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {children || (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
            aria-label="Add reaction"
          >
            <SmilePlus className="w-4 h-4" />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        className="w-auto p-0 border-none shadow-xl bg-transparent max-w-[calc(100vw-1.5rem)]"
      >
        <div className="bg-popover rounded-xl border overflow-hidden shadow-lg max-w-[352px] w-full">
          {customEmojis && customEmojis.length > 0 && (
            <div className="p-2 border-b bg-muted/20 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                Space Custom Emojis
              </div>
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                {customEmojis.map((ce) => (
                  <button
                    key={ce.id || ce.name}
                    type="button"
                    title={`:${ce.name}:`}
                    onClick={() => handleSelect(`:${ce.name}:`)}
                    className="p-1 rounded hover:bg-muted transition-colors"
                    data-testid={`picker-custom-emoji-${ce.name}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ce.imageUrl}
                      alt={`:${ce.name}:`}
                      className="w-5 h-5 object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Quick reactions bar */}
          <div className="flex items-center gap-1 p-2 border-b bg-muted/40">
            {recentEmojis.slice(0, 6).map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleSelect(emoji)}
                className="hover:scale-125 hover:bg-muted p-1 rounded text-lg transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>
          {/* Full emoji picker */}
          <DynamicPicker
            onEmojiSelect={(e: EmojiItem) => {
              const val = e.native || e.id || '';
              if (val) {
                handleSelect(val);
              }
            }}
            theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
            previewPosition="none"
            skinTonePosition="none"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
