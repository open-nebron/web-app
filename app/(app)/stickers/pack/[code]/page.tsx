'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Copy,
  Globe,
  Loader2,
  Lock,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';
import {
  stickersApi,
  type StickerMessagePayload,
} from '@/lib/stickers-api';
import { StickerInspectDialog } from '@/components/stickers/sticker-inspect-dialog';

export default function SharedStickerPackPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code || '';
  const queryClient = useQueryClient();
  const [copiedLink, setCopiedLink] = useState(false);
  const [inspectSticker, setInspectSticker] = useState<StickerMessagePayload | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['shared-sticker-pack', code],
    queryFn: () => stickersApi.getSharedPack(code),
    enabled: Boolean(code),
  });

  const saveMutation = useMutation({
    mutationFn: async (currentlySaved: boolean) => {
      if (!data?.pack) return false;
      if (currentlySaved) {
        await stickersApi.unsavePack(data.pack.id);
        return false;
      }
      await stickersApi.saveSharedPack(code);
      return true;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['shared-sticker-pack', code] });
      queryClient.invalidateQueries({ queryKey: ['sticker-packs'] });
      toast({ title: saved ? 'Pack saved to your picker' : 'Pack removed from saved' });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Pack update failed',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      toast({ title: 'Share link copied' });
    } catch {
      toast({ title: 'Copy failed' });
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto p-6 flex items-center justify-center py-20 text-muted-foreground gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading sticker pack...
      </div>
    );
  }

  if (error || !data?.pack) {
    return (
      <div className="max-w-lg mx-auto p-6 py-20 text-center space-y-3">
        <Lock className="w-10 h-10 mx-auto text-muted-foreground" />
        <h1 className="text-lg font-bold">Sticker Pack Unavailable</h1>
        <p className="text-sm text-muted-foreground">
          {error instanceof Error
            ? error.message
            : 'This sticker pack may be private or no longer exists.'}
        </p>
        <Button asChild variant="outline">
          <Link href="/chat">Back to Chat</Link>
        </Button>
      </div>
    );
  }

  const { pack, stickers, isSaved, isOwner } = data;

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <Link href="/settings/stickers">
            <ArrowLeft className="w-4 h-4" />
            Sticker Packs
          </Link>
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={copyShareUrl} className="gap-1.5">
          {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedLink ? 'Copied Link' : 'Copy Link'}
        </Button>
      </div>

      <Card>
        <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {pack.coverStickerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pack.coverStickerUrl}
                alt={pack.name}
                className="w-16 h-16 rounded-2xl object-contain bg-muted/40 border p-1.5 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-muted/40 border flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6 text-muted-foreground" />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <h1 className="text-xl font-bold truncate">{pack.name}</h1>
              {pack.description && (
                <p className="text-xs text-muted-foreground line-clamp-2">{pack.description}</p>
              )}
              <div className="flex items-center gap-2 flex-wrap pt-0.5">
                <Badge variant="secondary" className="text-[11px] gap-1">
                  {pack.isPublic ? (
                    <>
                      <Globe className="w-3 h-3 text-primary" /> Public Pack
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3" /> Private Pack
                    </>
                  )}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {stickers.length} stickers · {pack.installCount ?? 0} saves
                </span>
              </div>
            </div>
          </div>

          {pack.isPublic && !isOwner && (
            <Button
              type="button"
              variant={isSaved ? 'secondary' : 'default'}
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate(isSaved)}
              className="gap-1.5"
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="w-4 h-4" /> Saved in Picker
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" /> Save Pack
                </>
              )}
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
        {stickers.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() =>
              setInspectSticker({
                stickerId: st.id,
                packId: st.packId,
                fileUrl: st.fileUrl,
                name: st.name,
                format: st.format,
                width: st.width,
                height: st.height,
              })
            }
            className="flex flex-col items-center p-3 rounded-xl border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={st.fileUrl} alt={st.name} className="w-20 h-20 object-contain" />
            <span className="mt-1.5 text-[11px] text-muted-foreground truncate max-w-full">
              :{st.name}:
            </span>
          </button>
        ))}
      </div>

      <StickerInspectDialog
        open={Boolean(inspectSticker)}
        onOpenChange={(v) => {
          if (!v) setInspectSticker(null);
        }}
        sticker={inspectSticker}
      />
    </div>
  );
}
