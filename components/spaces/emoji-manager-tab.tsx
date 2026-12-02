'use client';

import React, { useState } from 'react';
import { Loader2, SmilePlus, Trash2, Upload } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { spacesQueryKeys, useDeleteSpaceEmoji, useSpaceEmojis } from '@/hooks/useSpaces';
import { spacesApi } from '@/lib/spaces-api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/use-toast';
import { normalizeStorageUrl } from '@/lib/utils';

const MAX_BYTES = 256 * 1024;
const MAX_DIM = 128;

async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.width, height: img.height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image dimensions'));
    };
    img.src = url;
  });
}

export function EmojiManagerTab({
  spaceId,
  canManageSpace,
}: {
  spaceId: string;
  canManageSpace: boolean;
}) {
  const queryClient = useQueryClient();
  const { data: emojis = [], isLoading } = useSpaceEmojis(spaceId);
  const deleteMutation = useDeleteSpaceEmoji(spaceId);

  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim().toLowerCase();
    if (!/^[a-z0-9_]{2,32}$/.test(cleanedName)) {
      toast({
        variant: 'destructive',
        title: 'Invalid emoji name',
        description: 'Use 2-32 lowercase letters, numbers, or underscores.',
      });
      return;
    }
    if (!file) {
      toast({ variant: 'destructive', title: 'Select a PNG or GIF file first' });
      return;
    }
    if (file.type !== 'image/png' && file.type !== 'image/gif') {
      toast({ variant: 'destructive', title: 'Only PNG and GIF images are allowed' });
      return;
    }
    if (file.size > MAX_BYTES) {
      toast({ variant: 'destructive', title: 'File must be 256 KB or smaller' });
      return;
    }

    try {
      setUploading(true);
      const dims = await readImageDimensions(file);
      if (dims.width > MAX_DIM || dims.height > MAX_DIM) {
        toast({
          variant: 'destructive',
          title: 'Image too large',
          description: `Dimensions (${dims.width}x${dims.height}) must not exceed ${MAX_DIM}x${MAX_DIM}.`,
        });
        return;
      }

      const slot = await spacesApi.getEmojiUploadUrl(spaceId, {
        contentType: file.type as 'image/png' | 'image/gif',
        contentLength: file.size,
      });

      const form = new FormData();
      Object.entries(slot.fields).forEach(([k, v]) => form.append(k, v));
      form.append('file', file);

      const uploadRes = await fetch(slot.uploadUrl, {
        method: 'POST',
        body: form,
      });
      if (!uploadRes.ok && uploadRes.status !== 204) {
        throw new Error(`Storage upload failed (${uploadRes.status})`);
      }

      await spacesApi.confirmEmoji(spaceId, {
        name: cleanedName,
        objectKey: slot.objectKey,
      });

      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.emojis(spaceId) });
      setName('');
      setFile(null);
      toast({ title: `Added :${cleanedName}: emoji` });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Emoji upload failed',
        description: err instanceof Error ? err.message : 'Upload failed',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      {canManageSpace && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <SmilePlus className="w-4 h-4 text-primary" /> Upload Custom Emoji
            </CardTitle>
            <CardDescription>
              PNG or GIF up to 256 KB and 128&times;128 pixels. Use in messages as <code>:name:</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpload} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="emoji-name-input">Emoji Name</Label>
                <Input
                  id="emoji-name-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="party_blob"
                  maxLength={32}
                  data-testid="emoji-name-input"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emoji-file-input">Image (PNG / GIF)</Label>
                <Input
                  id="emoji-file-input"
                  type="file"
                  accept="image/png,image/gif"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  data-testid="emoji-file-input"
                />
              </div>
              <Button type="submit" disabled={uploading} data-testid="emoji-upload-btn">
                {uploading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 mr-2" />
                )}
                Upload Emoji
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div>
        <h3 className="font-semibold text-sm mb-3">Space Custom Emojis ({emojis.length}/50)</h3>
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading emojis...
          </div>
        ) : emojis.length === 0 ? (
          <p className="text-sm text-muted-foreground">No custom emojis uploaded yet.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {emojis.map((emoji) => (
              <div
                key={emoji.id}
                data-testid={`custom-emoji-item-${emoji.name}`}
                className="border rounded-xl p-3 bg-card flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={normalizeStorageUrl(emoji.imageUrl)}
                    alt={`:${emoji.name}:`}
                    className="w-7 h-7 object-contain shrink-0"
                  />
                  <span className="text-xs font-mono truncate">:{emoji.name}:</span>
                </div>
                {canManageSpace && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(emoji.id)}
                    aria-label={`Delete :${emoji.name}:`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
