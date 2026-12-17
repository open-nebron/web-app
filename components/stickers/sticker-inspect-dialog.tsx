'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Copy,
  FolderPlus,
  Globe,
  Heart,
  Layers,
  Loader2,
  Lock,
  Plus,
  Send,
  Share2,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';
import {
  stickersApi,
  type StickerItem,
  type StickerMessagePayload,
} from '@/lib/stickers-api';

interface StickerInspectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sticker: StickerMessagePayload | null;
  onSendSticker?: (sticker: StickerItem) => void;
}

type InspectView = 'actions' | 'pack' | 'copy';

export function StickerInspectDialog({
  open,
  onOpenChange,
  sticker,
  onSendSticker,
}: StickerInspectDialogProps) {
  const queryClient = useQueryClient();
  const [view, setView] = useState<InspectView>('actions');
  const [copyName, setCopyName] = useState('');
  const [newPackName, setNewPackName] = useState('');
  const [newPackPublic, setNewPackPublic] = useState(false);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);

  useEffect(() => {
    if (open && sticker) {
      setView('actions');
      setCopyName(sticker.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30) || 'sticker');
      setNewPackName('');
      setNewPackPublic(false);
      setCopiedShareUrl(false);
    }
  }, [open, sticker]);

  const { data: info, isLoading } = useQuery({
    queryKey: ['sticker-info', sticker?.stickerId],
    queryFn: () => stickersApi.getStickerInfo(sticker!.stickerId),
    enabled: open && Boolean(sticker?.stickerId),
  });

  const { data: packDetail, isLoading: loadingPack } = useQuery({
    queryKey: ['sticker-pack-detail', info?.pack.id],
    queryFn: () => stickersApi.getPack(info!.pack.id),
    enabled: open && view === 'pack' && Boolean(info?.canUse && info?.pack.id),
  });

  const { data: myPacks = [], isLoading: loadingMyPacks } = useQuery({
    queryKey: ['sticker-packs', 'mine', 'shallow'],
    queryFn: () => stickersApi.listMyPacks(false),
    enabled: open && view === 'copy',
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sticker-info', sticker?.stickerId] });
    queryClient.invalidateQueries({ queryKey: ['sticker-favorites'] });
    queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
  };

  const favoriteMutation = useMutation({
    mutationFn: async (currentlyFav: boolean) => {
      if (!sticker) return false;
      if (currentlyFav) {
        await stickersApi.removeFavorite(sticker.stickerId);
        return false;
      }
      await stickersApi.addFavorite(sticker.stickerId);
      return true;
    },
    onSuccess: (added) => {
      invalidate();
      toast({ title: added ? 'Added to favorites' : 'Removed from favorites' });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Could not update favorite',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const savePackMutation = useMutation({
    mutationFn: async () => {
      if (!info?.pack) return false;
      if (info.isSaved) {
        await stickersApi.unsavePack(info.pack.id);
        return false;
      }
      await stickersApi.savePack(info.pack.id);
      return true;
    },
    onSuccess: (saved) => {
      invalidate();
      toast({ title: saved ? 'Pack saved to your picker' : 'Removed pack from saved' });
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
    mutationFn: async () => {
      if (!info?.pack) throw new Error('Pack unavailable');
      return stickersApi.sharePack(info.pack.id);
    },
    onSuccess: async (res) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const shareUrl = `${origin}${res.sharePath}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShareUrl(true);
        setTimeout(() => setCopiedShareUrl(false), 2500);
        toast({ title: 'Share link copied', description: shareUrl });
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

  const copyMutation = useMutation({
    mutationFn: async (input: { targetPackId?: string; newPackName?: string }) => {
      if (!sticker) throw new Error('No sticker selected');
      const cleaned = copyName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30) || 'sticker';
      return stickersApi.copyStickerToPack(sticker.stickerId, {
        ...input,
        newPackIsPublic: newPackPublic,
        name: cleaned,
      });
    },
    onSuccess: (res) => {
      invalidate();
      setView('actions');
      toast({ title: 'Sticker saved to pack', description: `Added to "${res.pack.name}"` });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Could not save sticker',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  if (!sticker) return null;

  const displaySticker = info?.sticker;
  const pack = info?.pack;
  const canUse = Boolean(info?.canUse);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {view !== 'actions' && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setView('actions')}
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
            )}
            <Sparkles className="w-4 h-4 text-primary" />
            <span>
              {view === 'pack'
                ? pack?.name || 'Sticker Pack'
                : view === 'copy'
                  ? 'Save Sticker to My Pack'
                  : `:${displaySticker?.name || sticker.name}:`}
            </span>
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading sticker details...
          </div>
        ) : view === 'pack' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {pack?.isPublic ? (
                  <Badge variant="secondary" className="gap-1">
                    <Globe className="w-3 h-3" /> Public Pack
                  </Badge>
                ) : (
                  <Badge variant="outline" className="gap-1">
                    <Lock className="w-3 h-3" /> Private (Only you)
                  </Badge>
                )}
                <span>{packDetail?.stickers.length ?? pack?.stickerCount ?? 0} stickers</span>
              </div>
              <div className="flex items-center gap-1.5">
                {info?.canSavePack && (
                  <Button
                    type="button"
                    size="sm"
                    variant={info.isSaved ? 'secondary' : 'default'}
                    disabled={savePackMutation.isPending}
                    onClick={() => savePackMutation.mutate()}
                    className="h-7 text-xs gap-1"
                  >
                    {info.isSaved ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5" /> Saved
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" /> Save Pack
                      </>
                    )}
                  </Button>
                )}
                {info?.canSharePack && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={shareMutation.isPending}
                    onClick={() => shareMutation.mutate()}
                    className="h-7 text-xs gap-1"
                  >
                    {copiedShareUrl ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                    {copiedShareUrl ? 'Copied' : 'Share'}
                  </Button>
                )}
              </div>
            </div>

            {loadingPack ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 max-h-[46vh] overflow-y-auto pr-1">
                {(packDetail?.stickers || []).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    title={`:${st.name}:`}
                    onClick={() => {
                      if (onSendSticker) {
                        onSendSticker(st);
                        onOpenChange(false);
                      }
                    }}
                    className="p-2 rounded-xl border border-transparent hover:border-border hover:bg-muted/60 aspect-square flex items-center justify-center cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={st.fileUrl} alt={st.name} className="w-14 h-14 object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : view === 'copy' ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="copy-sticker-name" className="text-xs">
                Sticker shortcode (a-z, 0-9)
              </Label>
              <Input
                id="copy-sticker-name"
                value={copyName}
                onChange={(e) => setCopyName(e.target.value)}
                maxLength={30}
                placeholder="wave1"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Save into existing pack</p>
              {loadingMyPacks ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading packs...
                </div>
              ) : myPacks.length === 0 ? (
                <p className="text-xs text-muted-foreground">No existing personal packs yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {myPacks.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={copyMutation.isPending}
                      onClick={() => copyMutation.mutate({ targetPackId: p.id })}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border hover:bg-muted/60 text-left text-sm cursor-pointer"
                    >
                      <span className="flex items-center gap-2 truncate">
                        {p.isPublic ? (
                          <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        )}
                        <span className="truncate">{p.name}</span>
                      </span>
                      <Plus className="w-4 h-4 text-primary shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5 pt-2 border-t">
              <p className="text-xs font-medium text-muted-foreground">Or create a new pack</p>
              <Input
                value={newPackName}
                onChange={(e) => setNewPackName(e.target.value)}
                maxLength={50}
                placeholder="New pack name..."
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={!newPackPublic ? 'default' : 'outline'}
                  className="flex-1 gap-1.5 text-xs"
                  onClick={() => setNewPackPublic(false)}
                >
                  <Lock className="w-3.5 h-3.5" /> Private (Only me)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={newPackPublic ? 'default' : 'outline'}
                  className="flex-1 gap-1.5 text-xs"
                  onClick={() => setNewPackPublic(true)}
                >
                  <Globe className="w-3.5 h-3.5" /> Public
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                className="w-full"
                disabled={!newPackName.trim() || copyMutation.isPending}
                onClick={() => copyMutation.mutate({ newPackName: newPackName.trim() })}
              >
                {copyMutation.isPending ? 'Saving...' : 'Create Pack & Add Sticker'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5 p-3 rounded-xl border bg-muted/30">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={displaySticker?.fileUrl || sticker.fileUrl}
                alt={displaySticker?.name || sticker.name}
                className="w-20 h-20 object-contain rounded-lg bg-background p-1 border shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="font-semibold text-sm truncate">
                  :{displaySticker?.name || sticker.name}:
                </div>
                <div className="text-xs text-muted-foreground truncate">
                  Pack: {pack?.name || 'Sticker Pack'}
                </div>
                <div className="flex items-center gap-2 flex-wrap pt-0.5">
                  {pack?.isPublic ? (
                    <Badge variant="secondary" className="text-[10px] gap-1">
                      <Globe className="w-3 h-3" /> Public Pack
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <Lock className="w-3 h-3" />{' '}
                      {info?.isOwner ? 'Private · Only you' : 'Private · Creator only'}
                    </Badge>
                  )}
                  {pack?.isPublic && typeof pack.installCount === 'number' && (
                    <span className="text-[11px] text-muted-foreground">
                      {pack.installCount} saves
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!canUse ? (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  This sticker belongs to a Private pack. Only its creator can use, save, copy, or share it.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {onSendSticker && displaySticker && (
                  <Button
                    type="button"
                    className="w-full gap-2"
                    onClick={() => {
                      onSendSticker(displaySticker);
                      onOpenChange(false);
                    }}
                  >
                    <Send className="w-4 h-4" />
                    Send Sticker Back
                  </Button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={favoriteMutation.isPending}
                    onClick={() => favoriteMutation.mutate(Boolean(info?.isFavorited))}
                    className="gap-1.5 text-xs"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        info?.isFavorited ? 'fill-rose-500 text-rose-500' : ''
                      }`}
                    />
                    {info?.isFavorited ? 'Favorited' : 'Favorite'}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setView('copy')}
                    className="gap-1.5 text-xs"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Add to My Pack
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setView('pack')}
                    className="gap-1.5 text-xs"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    View Pack ({pack?.stickerCount ?? 0})
                  </Button>

                  {info?.canSharePack ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={shareMutation.isPending}
                      onClick={() => shareMutation.mutate()}
                      className="gap-1.5 text-xs"
                    >
                      {copiedShareUrl ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedShareUrl ? 'Link Copied' : 'Share Pack'}
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" asChild className="gap-1.5 text-xs">
                      <Link href="/settings/stickers" onClick={() => onOpenChange(false)}>
                        <Lock className="w-3.5 h-3.5" />
                        Private Settings
                      </Link>
                    </Button>
                  )}
                </div>

                {info?.canSavePack && (
                  <Button
                    type="button"
                    variant={info.isSaved ? 'secondary' : 'outline'}
                    disabled={savePackMutation.isPending}
                    onClick={() => savePackMutation.mutate()}
                    className="w-full gap-2 text-xs"
                  >
                    {info.isSaved ? (
                      <>
                        <BookmarkCheck className="w-4 h-4" /> Saved Pack in Your Picker (Remove)
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-4 h-4" /> Save &quot;{pack?.name}&quot; Pack to Picker
                      </>
                    )}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
