'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkCheck,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';
import {
  readStickerDimensions,
  stickersApi,
  uploadStickerFileToR2,
  validateStickerFile,
  type StickerPack,
} from '@/lib/stickers-api';

interface StickerPackManagerProps {
  spaceId?: string;
  canManage?: boolean;
}

export function StickerPackManager({
  spaceId,
  canManage = true,
}: StickerPackManagerProps) {
  const queryClient = useQueryClient();
  const [packName, setPackName] = useState('');
  const [packDescription, setPackDescription] = useState('');
  const [createPublic, setCreatePublic] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [creatingPack, setCreatingPack] = useState(false);

  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [stickerName, setStickerName] = useState('');
  const [stickerFile, setStickerFile] = useState<File | null>(null);
  const [uploadingSticker, setUploadingSticker] = useState(false);

  const queryKey = spaceId ? ['sticker-packs', 'space', spaceId] : ['sticker-packs', 'mine'];

  const { data: packs = [], isLoading } = useQuery({
    queryKey,
    queryFn: () =>
      spaceId ? stickersApi.listSpacePacks(spaceId, true) : stickersApi.listMyPacks(true),
    staleTime: 15 * 1000,
  });

  const { data: savedPacks = [] } = useQuery({
    queryKey: ['sticker-packs', 'saved'],
    queryFn: () => stickersApi.listSavedPacks(true),
    enabled: !spaceId,
    staleTime: 15 * 1000,
  });

  const activePack: StickerPack | undefined =
    packs.find((p) => p.id === selectedPackId) ?? packs[0];

  const invalidatePacks = () => {
    queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
    queryClient.invalidateQueries({ queryKey: ['sticker-favorites'] });
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;

    const trimmed = packName.trim();
    if (!trimmed || trimmed.length > 50) {
      toast({
        variant: 'destructive',
        title: 'Invalid pack name',
        description: 'Pack name must be between 1 and 50 characters.',
      });
      return;
    }

    try {
      setCreatingPack(true);
      let created: StickerPack;
      if (coverFile) {
        const mime = validateStickerFile(coverFile);
        const slot = await stickersApi.getPackCoverUploadUrl({
          contentType: mime,
          contentLength: coverFile.size,
          ...(spaceId ? { spaceId } : {}),
        });
        await uploadStickerFileToR2(slot, coverFile);
        created = await stickersApi.confirmPackCreation({
          name: trimmed,
          description: packDescription.trim() || undefined,
          isPublic: createPublic,
          coverStickerKey: slot.objectKey,
          ownerType: spaceId ? 'space' : 'user',
          ...(spaceId ? { spaceId } : {}),
        });
      } else {
        created = await stickersApi.createPack({
          title: trimmed,
          description: packDescription.trim() || undefined,
          isPublic: createPublic,
        });
      }

      setPackName('');
      setPackDescription('');
      setCoverFile(null);
      setSelectedPackId(created.id);
      invalidatePacks();
      toast({
        title: created.isPublic ? 'Public pack created' : 'Private pack created',
        description: created.isPublic
          ? `"${created.name}" is public and shareable.`
          : `"${created.name}" is private — only you can use it.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not create sticker pack',
        description: err instanceof Error ? err.message : 'Upload failed',
      });
    } finally {
      setCreatingPack(false);
    }
  };

  const handleUploadSticker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !activePack) return;

    const normalizedName = stickerName.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normalizedName || normalizedName.length > 30) {
      toast({
        variant: 'destructive',
        title: 'Invalid sticker name',
        description: 'Name must be 1–30 lowercase letters or digits (a-z, 0-9).',
      });
      return;
    }

    if (!stickerFile) {
      toast({
        variant: 'destructive',
        title: 'File required',
        description: 'Choose a WebP, GIF, APNG, or PNG file (max 1 MB).',
      });
      return;
    }

    try {
      setUploadingSticker(true);
      const mime = validateStickerFile(stickerFile);
      const dims = await readStickerDimensions(stickerFile);
      const slot = await stickersApi.getStickerUploadUrl(activePack.id, {
        contentType: mime,
        contentLength: stickerFile.size,
      });
      await uploadStickerFileToR2(slot, stickerFile);
      await stickersApi.confirmSticker(activePack.id, {
        name: normalizedName,
        fileKey: slot.objectKey,
        width: dims.width,
        height: dims.height,
      });

      setStickerName('');
      setStickerFile(null);
      invalidatePacks();
      toast({ title: 'Sticker added', description: `:${normalizedName}: uploaded to ${activePack.name}.` });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Failed uploading sticker',
        description: err instanceof Error ? err.message : 'Upload failed',
      });
    } finally {
      setUploadingSticker(false);
    }
  };

  const publishMutation = useMutation({
    mutationFn: ({ packId, isPublic }: { packId: string; isPublic: boolean }) =>
      stickersApi.updatePack(packId, { isPublic }),
    onSuccess: (pack) => {
      invalidatePacks();
      toast({
        title: pack.isPublic ? 'Pack is now Public' : 'Pack set to Private (Only you)',
        description: pack.isPublic
          ? `"${pack.name}" is visible in Discover and can be shared via link.`
          : `"${pack.name}" is now private. Existing share links are disabled.`,
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Could not update pack visibility',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const shareMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.sharePack(packId),
    onSuccess: async (res) => {
      invalidatePacks();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const shareUrl = `${origin}${res.sharePath}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: 'Share link copied', description: shareUrl });
      } catch {
        toast({ title: 'Share link ready', description: shareUrl });
      }
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Cannot share private pack',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const unsaveMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.unsavePack(packId),
    onSuccess: () => {
      invalidatePacks();
      toast({ title: 'Removed pack from saved' });
    },
  });

  const deleteStickerMutation = useMutation({
    mutationFn: ({ packId, stickerId }: { packId: string; stickerId: string }) =>
      stickersApi.deleteSticker(packId, stickerId),
    onSuccess: () => {
      invalidatePacks();
      toast({ title: 'Sticker deleted' });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Failed to delete sticker',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const deletePackMutation = useMutation({
    mutationFn: (packId: string) => stickersApi.deletePack(packId),
    onSuccess: (_, deletedId) => {
      if (selectedPackId === deletedId) setSelectedPackId(null);
      invalidatePacks();
      toast({ title: 'Sticker pack deleted' });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Failed to delete sticker pack',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  return (
    <div className="space-y-6">
      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              {spaceId ? 'Create Space Sticker Pack' : 'Create Sticker Pack'}
            </CardTitle>
            <CardDescription>
              Create Private (only you can use) or Public (shareable &amp; discoverable) packs. Max 1 MB per sticker.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreatePack} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sticker-pack-name">Pack name</Label>
                  <Input
                    id="sticker-pack-name"
                    value={packName}
                    onChange={(e) => setPackName(e.target.value)}
                    maxLength={50}
                    placeholder="e.g. Cozy Reactions"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sticker-pack-cover">Cover sticker (optional, max 1 MB)</Label>
                  <Input
                    id="sticker-pack-cover"
                    type="file"
                    accept="image/webp,image/gif,image/apng,image/png"
                    onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto] items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="sticker-pack-desc">Description (optional)</Label>
                  <Input
                    id="sticker-pack-desc"
                    value={packDescription}
                    onChange={(e) => setPackDescription(e.target.value)}
                    maxLength={200}
                    placeholder="Describe this pack..."
                  />
                </div>
                {!spaceId && (
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={!createPublic ? 'default' : 'outline'}
                      onClick={() => setCreatePublic(false)}
                      className="gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Private (Only me)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={createPublic ? 'default' : 'outline'}
                      onClick={() => setCreatePublic(true)}
                      className="gap-1.5"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Public
                    </Button>
                  </div>
                )}
                <Button type="submit" disabled={creatingPack} className="gap-1.5">
                  {creatingPack ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Create pack
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {spaceId ? 'Space Sticker Packs' : 'My Sticker Packs'} ({packs.length})
          </CardTitle>
          <CardDescription>
            {canManage
              ? 'Select a pack to upload stickers, toggle Private vs Public visibility, share links, or remove stickers.'
              : 'Browse sticker packs belonging to this space.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading sticker packs...
            </div>
          ) : packs.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6">
              No sticker packs yet. Create one above to get started.
            </p>
          ) : (
            <div className="grid gap-6 md:grid-cols-[240px_1fr]">
              {/* Pack list sidebar */}
              <div className="space-y-2">
                {packs.map((pack) => {
                  const selected = activePack?.id === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setSelectedPackId(pack.id)}
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected ? 'bg-primary/10 border-primary/50' : 'hover:bg-muted/60 border-border'
                      }`}
                    >
                      {pack.coverStickerUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={pack.coverStickerUrl}
                          alt={pack.name}
                          className="w-10 h-10 rounded-lg object-contain bg-muted/40 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-muted/40 flex items-center justify-center shrink-0">
                          <Sparkles className="w-4 h-4 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{pack.name}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span>{pack.stickers?.length ?? pack.stickerCount ?? 0} stickers</span>
                          <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 gap-0.5">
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
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active pack details */}
              {activePack && (
                <div className="space-y-4 border rounded-xl p-4 bg-muted/20">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b">
                    <div className="flex items-center gap-3 min-w-0">
                      {activePack.coverStickerUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activePack.coverStickerUrl}
                          alt={activePack.name}
                          className="w-12 h-12 rounded-xl object-contain bg-background border p-1"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-background border flex items-center justify-center">
                          <Sparkles className="w-5 h-5 text-muted-foreground" />
                        </div>
                      )}
                      <div>
                        <h3 className="font-semibold text-sm">{activePack.name}</h3>
                        <p className="text-xs text-muted-foreground">
                          {activePack.stickers?.length ?? 0} stickers ·{' '}
                          {activePack.isPublic
                            ? `Public (${activePack.installCount ?? 0} saves)`
                            : 'Private (Only you can use)'}
                        </p>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={publishMutation.isPending}
                          onClick={() =>
                            publishMutation.mutate({
                              packId: activePack.id,
                              isPublic: !activePack.isPublic,
                            })
                          }
                          className="gap-1.5"
                        >
                          {activePack.isPublic ? (
                            <>
                              <Lock className="w-3.5 h-3.5" /> Make Private
                            </>
                          ) : (
                            <>
                              <Globe className="w-3.5 h-3.5" /> Make Public
                            </>
                          )}
                        </Button>
                        {activePack.isPublic && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={shareMutation.isPending}
                            onClick={() => shareMutation.mutate(activePack.id)}
                            className="gap-1.5"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            Share Pack
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={deletePackMutation.isPending}
                          onClick={() => deletePackMutation.mutate(activePack.id)}
                          className="gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete pack
                        </Button>
                      </div>
                    )}
                  </div>

                  {canManage && (
                    <form
                      onSubmit={handleUploadSticker}
                      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end bg-background p-3 rounded-lg border"
                    >
                      <div className="space-y-1">
                        <Label htmlFor="sticker-item-name" className="text-xs">
                          Sticker shortcode (a-z, 0-9)
                        </Label>
                        <Input
                          id="sticker-item-name"
                          value={stickerName}
                          onChange={(e) => setStickerName(e.target.value)}
                          maxLength={30}
                          placeholder="wave1"
                          className="h-9"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="sticker-item-file" className="text-xs">
                          WebP / GIF / APNG / PNG (max 1 MB)
                        </Label>
                        <Input
                          id="sticker-item-file"
                          type="file"
                          accept="image/webp,image/gif,image/apng,image/png"
                          onChange={(e) => setStickerFile(e.target.files?.[0] ?? null)}
                          className="h-9"
                        />
                      </div>
                      <Button type="submit" size="sm" disabled={uploadingSticker} className="h-9 gap-1.5">
                        {uploadingSticker ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        Add sticker
                      </Button>
                    </form>
                  )}

                  {(activePack.stickers?.length ?? 0) === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-xs text-muted-foreground gap-1.5">
                      <ImagePlus className="w-6 h-6 opacity-40" />
                      <p>No stickers in this pack yet.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                      {(activePack.stickers || []).map((st) => (
                        <div
                          key={st.id}
                          className="group relative flex flex-col items-center p-2 rounded-xl border bg-background"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={st.fileUrl}
                            alt={st.name}
                            loading="lazy"
                            className="w-16 h-16 object-contain"
                          />
                          <span className="mt-1 text-[11px] text-muted-foreground truncate max-w-full">
                            :{st.name}:
                          </span>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() =>
                                deleteStickerMutation.mutate({ packId: activePack.id, stickerId: st.id })
                              }
                              aria-label={`Delete sticker ${st.name}`}
                              className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-1 rounded-full bg-destructive text-destructive-foreground shadow transition-opacity cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {!spaceId && savedPacks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BookmarkCheck className="w-4 h-4 text-primary" />
              Saved Public Sticker Packs ({savedPacks.length})
            </CardTitle>
            <CardDescription>
              Public packs saved from friends, chat stickers, or Discover.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {savedPacks.map((pack) => (
              <div
                key={pack.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border bg-muted/20"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {pack.coverStickerUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={pack.coverStickerUrl}
                      alt={pack.name}
                      className="w-10 h-10 rounded-lg object-contain bg-background border p-0.5"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{pack.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {pack.stickers?.length ?? pack.stickerCount ?? 0} stickers · Public
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => shareMutation.mutate(pack.id)}
                    className="gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={unsaveMutation.isPending}
                    onClick={() => unsaveMutation.mutate(pack.id)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
