'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Flame, FolderHeart, History, Loader2, Send, Settings, Sparkles, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { spacesApi } from '@/lib/spaces-api';
import {
  getRecentStickers,
  recordRecentSticker,
  stickersApi,
  type StickerItem,
  type StickerMessagePayload,
  type StickerPack,
} from '@/lib/stickers-api';

interface StickerPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectSticker: (sticker: StickerItem) => void;
  spaceId?: string | null;
  highlightSticker?: StickerMessagePayload | null;
  title?: string;
}

export function StickerPicker({
  open,
  onOpenChange,
  onSelectSticker,
  spaceId,
  highlightSticker,
  title = 'Stickers',
}: StickerPickerProps) {
  const [tab, setTab] = useState<'recent' | 'mine' | 'space' | 'trending'>(
    spaceId ? 'space' : 'mine'
  );
  const [recentStickers, setRecentStickers] = useState<StickerItem[]>([]);

  useEffect(() => {
    if (open) {
      const recents = getRecentStickers();
      setRecentStickers(recents);
      if (recents.length > 0 && !highlightSticker) {
        setTab('recent');
      } else if (spaceId) {
        setTab('space');
      } else {
        setTab('mine');
      }
    }
  }, [open, spaceId, highlightSticker]);

  const { data: myPacks = [], isLoading: loadingMine } = useQuery({
    queryKey: ['sticker-packs', 'mine'],
    queryFn: () => stickersApi.listMyPacks(true),
    enabled: open,
    staleTime: 30 * 1000,
  });

  const { data: trendingPacks = [], isLoading: loadingTrending } = useQuery({
    queryKey: ['sticker-packs', 'trending'],
    queryFn: () => stickersApi.listTrendingPacks(true),
    enabled: open,
    staleTime: 60 * 1000,
  });

  const { data: joinedSpaces = [] } = useQuery({
    queryKey: ['my-spaces-for-stickers'],
    queryFn: () => spacesApi.listMySpaces(),
    enabled: open && !spaceId,
    staleTime: 60 * 1000,
  });

  const { data: spacePacks = [], isLoading: loadingSpace } = useQuery({
    queryKey: ['sticker-packs', 'space', spaceId || joinedSpaces.map((s) => s.id).join(',')],
    queryFn: async (): Promise<StickerPack[]> => {
      if (spaceId) {
        return stickersApi.listSpacePacks(spaceId, true);
      }
      if (joinedSpaces.length === 0) return [];
      const results = await Promise.all(
        joinedSpaces.slice(0, 8).map((s) => stickersApi.listSpacePacks(s.id, true).catch(() => []))
      );
      return results.flat();
    },
    enabled: open && (Boolean(spaceId) || joinedSpaces.length > 0),
    staleTime: 30 * 1000,
  });

  const spaceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of joinedSpaces) {
      map.set(s.id, s.name);
    }
    return map;
  }, [joinedSpaces]);

  const handlePick = (sticker: StickerItem) => {
    const updated = recordRecentSticker(sticker);
    setRecentStickers(updated);
    onSelectSticker(sticker);
    onOpenChange(false);
  };

  const renderPackList = (
    packs: StickerPack[],
    loading: boolean,
    emptyText: string,
    showSpaceTag = false
  ) => {
    if (loading) {
      return (
        <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading stickers...</span>
        </div>
      );
    }

    const nonEmptyPacks = packs.filter((p) => (p.stickers?.length ?? 0) > 0);
    if (nonEmptyPacks.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-10 px-4 text-center text-sm text-muted-foreground gap-2">
          <Sparkles className="w-7 h-7 opacity-40" />
          <p>{emptyText}</p>
          <Link
            href="/settings/stickers"
            onClick={() => onOpenChange(false)}
            className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
          >
            <Settings className="w-3.5 h-3.5" />
            Manage sticker packs
          </Link>
        </div>
      );
    }

    return (
      <div className="space-y-4 max-h-[48vh] overflow-y-auto pr-1">
        {nonEmptyPacks.map((pack) => (
          <div key={pack.id} className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                {pack.coverStickerUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pack.coverStickerUrl}
                    alt={pack.name}
                    className="w-5 h-5 rounded object-contain shrink-0"
                  />
                )}
                <span className="text-xs font-semibold truncate">{pack.name}</span>
                {showSpaceTag && pack.spaceId && spaceNameById.get(pack.spaceId) && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground truncate">
                    {spaceNameById.get(pack.spaceId)}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-muted-foreground shrink-0">
                {pack.stickers?.length ?? 0}
              </span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {(pack.stickers || []).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handlePick(st)}
                  title={`:${st.name}:`}
                  data-testid={`sticker-item-${st.id}`}
                  className="group flex flex-col items-center justify-center p-2 rounded-xl border border-transparent hover:border-border hover:bg-muted/60 transition-all cursor-pointer aspect-square"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={st.fileUrl}
                    alt={st.name}
                    loading="lazy"
                    className="w-14 h-14 object-contain group-hover:scale-105 transition-transform"
                  />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="sticker-picker-sheet"
        className="sm:max-w-lg w-full p-0 gap-0 overflow-hidden sm:rounded-2xl max-sm:fixed max-sm:bottom-0 max-sm:top-auto max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-2xl"
      >
        <DialogHeader className="px-4 py-3 border-b flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            {title}
          </DialogTitle>
          <div className="flex items-center gap-1.5">
            <Link
              href="/settings/stickers"
              onClick={() => onOpenChange(false)}
              className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted transition-colors"
            >
              Manage packs
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full"
              onClick={() => onOpenChange(false)}
              aria-label="Close sticker picker"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </DialogHeader>

        {highlightSticker && (
          <div
            data-testid="sticker-picker-quick-send"
            className="px-4 py-2.5 bg-primary/5 border-b flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={highlightSticker.fileUrl}
                alt={highlightSticker.name}
                className="w-11 h-11 object-contain rounded-lg bg-background p-1 border shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">:{highlightSticker.name}:</p>
                <p className="text-[11px] text-muted-foreground">Send this sticker back</p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 shrink-0"
              onClick={() =>
                handlePick({
                  id: highlightSticker.stickerId,
                  packId: highlightSticker.packId,
                  name: highlightSticker.name,
                  fileKey: '',
                  fileUrl: highlightSticker.fileUrl,
                  format: highlightSticker.format,
                  width: highlightSticker.width || 512,
                  height: highlightSticker.height || 512,
                  sizeBytes: 0,
                  createdAt: new Date().toISOString(),
                })
              }
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </Button>
          </div>
        )}

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="w-full p-3">
          <TabsList className="grid grid-cols-4 w-full mb-3">
            <TabsTrigger value="recent" className="text-xs gap-1 px-1.5">
              <History className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Recent</span>
            </TabsTrigger>
            <TabsTrigger value="mine" className="text-xs gap-1 px-1.5">
              <FolderHeart className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">My packs</span>
            </TabsTrigger>
            <TabsTrigger value="space" className="text-xs gap-1 px-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Spaces</span>
            </TabsTrigger>
            <TabsTrigger value="trending" className="text-xs gap-1 px-1.5">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Trending</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="recent" className="mt-0">
            {recentStickers.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No recently used stickers yet.
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-[48vh] overflow-y-auto">
                {recentStickers.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handlePick(st)}
                    title={`:${st.name}:`}
                    className="flex items-center justify-center p-2 rounded-xl hover:bg-muted/60 transition-colors cursor-pointer aspect-square"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={st.fileUrl}
                      alt={st.name}
                      loading="lazy"
                      className="w-14 h-14 object-contain"
                    />
                  </button>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="mine" className="mt-0">
            {renderPackList(myPacks, loadingMine, 'You have not created any sticker packs yet.')}
          </TabsContent>

          <TabsContent value="space" className="mt-0">
            {renderPackList(spacePacks, loadingSpace, 'No space sticker packs available.', !spaceId)}
          </TabsContent>

          <TabsContent value="trending" className="mt-0">
            {renderPackList(trendingPacks, loadingTrending, 'No public trending sticker packs yet.')}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
