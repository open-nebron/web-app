'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkCheck,
  BookmarkPlus,
  Flame,
  FolderHeart,
  Globe,
  Heart,
  History,
  Info,
  Loader2,
  Lock,
  Search,
  Send,
  Settings,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';
import { spacesApi } from '@/lib/spaces-api';
import {
  getRecentStickers,
  recordRecentSticker,
  stickersApi,
  type StickerItem,
  type StickerMessagePayload,
  type StickerPack,
} from '@/lib/stickers-api';
import { StickerInspectDialog } from './sticker-inspect-dialog';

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
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'favorites' | 'recent' | 'mine' | 'saved' | 'space' | 'trending'>(
    spaceId ? 'space' : 'mine'
  );
  const [recentStickers, setRecentStickers] = useState<StickerItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectSticker, setInspectSticker] = useState<StickerMessagePayload | null>(null);

  useEffect(() => {
    if (open) {
      const recents = getRecentStickers();
      setRecentStickers(recents);
      setSearchQuery('');
      if (recents.length > 0 && !highlightSticker) {
        setTab('recent');
      } else if (spaceId) {
        setTab('space');
      } else {
        setTab('mine');
      }
    }
  }, [open, spaceId, highlightSticker]);

  const { data: favorites = [], isLoading: loadingFavorites } = useQuery({
    queryKey: ['sticker-favorites'],
    queryFn: () => stickersApi.listFavorites(),
    enabled: open,
    staleTime: 15 * 1000,
  });

  const { data: myPacks = [], isLoading: loadingMine } = useQuery({
    queryKey: ['sticker-packs', 'mine'],
    queryFn: () => stickersApi.listMyPacks(true),
    enabled: open,
    staleTime: 30 * 1000,
  });

  const { data: savedPacks = [], isLoading: loadingSaved } = useQuery({
    queryKey: ['sticker-packs', 'saved'],
    queryFn: () => stickersApi.listSavedPacks(true),
    enabled: open,
    staleTime: 30 * 1000,
  });

  const { data: trendingPacks = [], isLoading: loadingTrending } = useQuery({
    queryKey: ['sticker-packs', 'trending', searchQuery.trim()],
    queryFn: () => stickersApi.listTrendingPacks(true, searchQuery.trim() || undefined),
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

  const { data: searchResults = [], isLoading: loadingSearch } = useQuery({
    queryKey: ['sticker-search', searchQuery.trim()],
    queryFn: () => stickersApi.searchStickers(searchQuery.trim(), 40),
    enabled: open && searchQuery.trim().length > 0,
    staleTime: 10 * 1000,
  });

  const savePackMutation = useMutation({
    mutationFn: async ({ packId, currentlySaved }: { packId: string; currentlySaved: boolean }) => {
      if (currentlySaved) {
        await stickersApi.unsavePack(packId);
        return false;
      }
      await stickersApi.savePack(packId);
      return true;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
      toast({ title: saved ? 'Pack saved to your picker' : 'Removed from saved packs' });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Pack update failed',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const shareMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.sharePack(packId),
    onSuccess: async (res) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const shareUrl = `${origin}${res.sharePath}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: 'Pack share link copied', description: shareUrl });
      } catch {
        toast({ title: 'Share link ready', description: shareUrl });
      }
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Cannot share pack',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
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

  const openInspect = (st: StickerItem) => {
    setInspectSticker({
      stickerId: st.id,
      packId: st.packId,
      fileUrl: st.fileUrl,
      name: st.name,
      format: st.format,
      width: st.width,
      height: st.height,
    });
  };

  const renderStickerButton = (st: StickerItem) => (
    <div key={st.id} className="group relative aspect-square">
      <button
        type="button"
        onClick={() => handlePick(st)}
        onContextMenu={(e) => {
          e.preventDefault();
          openInspect(st);
        }}
        title={`:${st.name}: (right-click for pack, favorites & share)`}
        data-testid={`sticker-item-${st.id}`}
        className="w-full h-full flex flex-col items-center justify-center p-2 rounded-xl border border-transparent hover:border-border hover:bg-muted/60 transition-all cursor-pointer"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={st.fileUrl}
          alt={st.name}
          loading="lazy"
          className="w-14 h-14 object-contain group-hover:scale-105 transition-transform"
        />
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openInspect(st);
        }}
        aria-label={`More options for ${st.name}`}
        className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 p-1 rounded-full bg-background/90 border shadow-sm hover:bg-accent transition-opacity cursor-pointer"
      >
        <Info className="w-3 h-3 text-muted-foreground" />
      </button>
    </div>
  );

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
      <div className="space-y-4 max-h-[46vh] overflow-y-auto pr-1">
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
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 gap-0.5 shrink-0">
                  {pack.isPublic ? (
                    <>
                      <Globe className="w-2.5 h-2.5 text-primary" /> Public
                    </>
                  ) : (
                    <>
                      <Lock className="w-2.5 h-2.5" /> Private
                    </>
                  )}
                </Badge>
                {showSpaceTag && pack.spaceId && spaceNameById.get(pack.spaceId) && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground truncate">
                    {spaceNameById.get(pack.spaceId)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {pack.isPublic && !pack.isOwner && (
                  <Button
                    type="button"
                    size="sm"
                    variant={pack.isSaved ? 'secondary' : 'outline'}
                    disabled={savePackMutation.isPending}
                    onClick={() =>
                      savePackMutation.mutate({
                        packId: pack.id,
                        currentlySaved: Boolean(pack.isSaved),
                      })
                    }
                    className="h-6 px-2 text-[10px] gap-1"
                  >
                    {pack.isSaved ? (
                      <>
                        <BookmarkCheck className="w-3 h-3" /> Saved
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3 h-3" /> Save
                      </>
                    )}
                  </Button>
                )}
                {pack.isPublic && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6"
                    title="Copy pack share link"
                    onClick={() => shareMutation.mutate(pack.id)}
                  >
                    <Share2 className="w-3 h-3" />
                  </Button>
                )}
                <span className="text-[11px] text-muted-foreground ml-1">
                  {pack.stickers?.length ?? 0}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
              {(pack.stickers || []).map(renderStickerButton)}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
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

          <div className="px-3 pt-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stickers or packs..."
                className="h-8 pl-8 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {searchQuery.trim() ? (
            <div className="p-3">
              {loadingSearch ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground gap-2 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Searching...</span>
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  No matching stickers found.
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-[46vh] overflow-y-auto">
                  {searchResults.map(renderStickerButton)}
                </div>
              )}
            </div>
          ) : (
            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="w-full p-3">
              <TabsList className="grid grid-cols-6 w-full mb-3">
                <TabsTrigger value="favorites" className="text-[11px] gap-1 px-1">
                  <Heart className="w-3 h-3 shrink-0" />
                  <span className="truncate">Favs</span>
                </TabsTrigger>
                <TabsTrigger value="recent" className="text-[11px] gap-1 px-1">
                  <History className="w-3 h-3 shrink-0" />
                  <span className="truncate">Recent</span>
                </TabsTrigger>
                <TabsTrigger value="mine" className="text-[11px] gap-1 px-1">
                  <FolderHeart className="w-3 h-3 shrink-0" />
                  <span className="truncate">Mine</span>
                </TabsTrigger>
                <TabsTrigger value="saved" className="text-[11px] gap-1 px-1">
                  <BookmarkCheck className="w-3 h-3 shrink-0" />
                  <span className="truncate">Saved</span>
                </TabsTrigger>
                <TabsTrigger value="space" className="text-[11px] gap-1 px-1">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="truncate">Spaces</span>
                </TabsTrigger>
                <TabsTrigger value="trending" className="text-[11px] gap-1 px-1">
                  <Flame className="w-3 h-3 shrink-0" />
                  <span className="truncate">Discover</span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="favorites" className="mt-0">
                {loadingFavorites ? (
                  <div className="flex items-center justify-center py-10 text-muted-foreground gap-2 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading favorites...
                  </div>
                ) : favorites.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No favorite stickers yet. Right-click or click the info icon on any sticker to favorite it.
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-[46vh] overflow-y-auto">
                    {favorites.map((entry) => renderStickerButton(entry.sticker))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="recent" className="mt-0">
                {recentStickers.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No recently used stickers yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-[46vh] overflow-y-auto">
                    {recentStickers.map(renderStickerButton)}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="mine" className="mt-0">
                {renderPackList(myPacks, loadingMine, 'You have not created any sticker packs yet.')}
              </TabsContent>

              <TabsContent value="saved" className="mt-0">
                {renderPackList(
                  savedPacks,
                  loadingSaved,
                  'No saved public packs yet. Browse Discover or open a shared pack link.'
                )}
              </TabsContent>

              <TabsContent value="space" className="mt-0">
                {renderPackList(spacePacks, loadingSpace, 'No space sticker packs available.', !spaceId)}
              </TabsContent>

              <TabsContent value="trending" className="mt-0">
                {renderPackList(
                  trendingPacks,
                  loadingTrending,
                  'No public trending sticker packs yet.'
                )}
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      <StickerInspectDialog
        open={Boolean(inspectSticker)}
        onOpenChange={(v) => {
          if (!v) setInspectSticker(null);
        }}
        sticker={inspectSticker}
        onSendSticker={handlePick}
      />
    </>
  );
}
