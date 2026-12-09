'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { spacesApi, type Space } from '@/lib/spaces-api';
import { normalizeStorageUrl } from '@/lib/utils';
import { useEditSpace } from '@/hooks/useSpaces';
import { toast } from '@/components/ui/use-toast';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';

interface SpaceSettingsDialogProps {
  space: Space;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SpaceSettingsDialog({ space, open, onOpenChange }: SpaceSettingsDialogProps) {
  const editMutation = useEditSpace(space.id);
  const [name, setName] = useState(space.name);
  const [description, setDescription] = useState(space.description || '');
  const [iconKey, setIconKey] = useState(space.iconKey || '');
  const [uploadingIcon, setUploadingIcon] = useState(false);

  useEffect(() => {
    setName(space.name);
    setDescription(space.description || '');
    setIconKey(space.iconKey || '');
  }, [space]);

  const handleUploadIcon = async (file: File | undefined) => {
    if (!file) return;
    setUploadingIcon(true);
    try {
      const objectKey = await spacesApi.uploadSpaceAsset(space.id, 'icon', file);
      setIconKey(objectKey);
      await editMutation.mutateAsync({ iconKey: objectKey });
      toast({ title: 'Space icon updated' });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Unable to upload icon',
      });
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await editMutation.mutateAsync({
        name: name.trim(),
        description: description.trim() || null,
        iconKey: iconKey.trim() || null,
      });
      toast({ title: 'Space updated' });
      onOpenChange(false);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not update space',
        description: err instanceof Error ? err.message : 'Update failed',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Space Profile</DialogTitle>
          <DialogDescription>
            Customize your space name, description, and icon.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="quick-space-name">Name</Label>
            <Input
              id="quick-space-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Space Icon</Label>
            <div className="flex items-center gap-3">
              {iconKey ? (
                <img
                  src={normalizeStorageUrl(iconKey)}
                  alt="Space icon"
                  className="h-12 w-12 rounded-xl object-cover border"
                />
              ) : null}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium hover:bg-muted">
                {uploadingIcon ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                <span>{uploadingIcon ? 'Uploading...' : 'Upload from Gallery'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  disabled={uploadingIcon}
                  onChange={(e) => {
                    void handleUploadIcon(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {iconKey ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={uploadingIcon}
                  onClick={() => {
                    setIconKey('');
                    void editMutation.mutateAsync({ iconKey: null });
                  }}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="quick-space-desc">Description</Label>
            <Textarea
              id="quick-space-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={editMutation.isPending}>
              {editMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
