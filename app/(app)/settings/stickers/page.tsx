'use client';

import * as React from 'react';
import { StickerPackManager } from '@/components/stickers/sticker-pack-manager';

export default function StickersSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Animated Stickers</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Create and manage your animated WebP, GIF, APNG, and PNG sticker packs for DMs, groups, and space channels.
        </p>
      </div>
      <StickerPackManager />
    </div>
  );
}
