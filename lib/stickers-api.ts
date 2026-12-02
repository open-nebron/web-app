import { apiFetch } from './api';
import { normalizeStorageUrl } from './utils';

export type StickerFormat = 'webp' | 'gif' | 'apng' | 'png';

export const ACCEPTED_STICKER_MIME_TYPES = [
  'image/webp',
  'image/gif',
  'image/apng',
  'image/png',
] as const;

export type AcceptedStickerMimeType = (typeof ACCEPTED_STICKER_MIME_TYPES)[number];

export const MAX_STICKER_BYTES = 1048576; // 1 MB

export const RECENT_STICKERS_STORAGE_KEY = 'nebron:recent_stickers';

export interface StickerPresignedSlot {
  uploadUrl: string;
  fields: Record<string, string>;
  objectKey: string;
  expiresAt: string;
  maxBytes: number;
}

export interface StickerItem {
  id: string;
  packId: string;
  name: string;
  fileKey: string;
  fileUrl: string;
  format: StickerFormat;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
}

export interface StickerPack {
  id: string;
  ownerId: string;
  ownerType: 'user' | 'space';
  spaceId: string | null;
  name: string;
  coverStickerKey: string;
  coverStickerUrl: string;
  isPublic: boolean;
  usageCount: number;
  stickerCount?: number;
  stickers?: StickerItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StickerMessagePayload {
  stickerId: string;
  packId: string;
  fileUrl: string;
  name: string;
  format: StickerFormat;
  width?: number;
  height?: number;
}

export function parseStickerMessageBody(body: string | null | undefined): StickerMessagePayload | null {
  if (!body) return null;
  try {
    const parsed = JSON.parse(body) as Partial<StickerMessagePayload>;
    if (!parsed || typeof parsed.stickerId !== 'string' || typeof parsed.fileUrl !== 'string') {
      return null;
    }
    return {
      stickerId: parsed.stickerId,
      packId: parsed.packId || '',
      fileUrl: normalizeStorageUrl(parsed.fileUrl),
      name: parsed.name || 'sticker',
      format: (parsed.format as StickerFormat) || 'webp',
      width: parsed.width,
      height: parsed.height,
    };
  } catch {
    return null;
  }
}

export function validateStickerFile(file: File): AcceptedStickerMimeType {
  if (!ACCEPTED_STICKER_MIME_TYPES.includes(file.type as AcceptedStickerMimeType)) {
    throw new Error('Sticker must be an animated or static WebP, GIF, APNG, or PNG file.');
  }
  if (file.size <= 0 || file.size > MAX_STICKER_BYTES) {
    throw new Error('Sticker file size must be between 1 byte and 1 MB.');
  }
  return file.type as AcceptedStickerMimeType;
}

export async function readStickerDimensions(file: File): Promise<{ width: number; height: number }> {
  if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return { width: 512, height: 512 };
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth > 0 ? img.naturalWidth : 512;
      const height = img.naturalHeight > 0 ? img.naturalHeight : 512;
      URL.revokeObjectURL(url);
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 512, height: 512 });
    };
    img.src = url;
  });
}

export async function uploadStickerFileToR2(slot: StickerPresignedSlot, file: File): Promise<void> {
  const formData = new FormData();
  for (const [k, v] of Object.entries(slot.fields)) {
    formData.append(k, v);
  }
  formData.append('file', file);

  const uploadUrl = normalizeStorageUrl(slot.uploadUrl);
  const res = await fetch(uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    throw new Error(`Sticker upload to storage failed (${res.status})`);
  }
}

export function getRecentStickers(): StickerItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STICKERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StickerItem[]) : [];
  } catch {
    return [];
  }
}

export function recordRecentSticker(sticker: StickerItem): StickerItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const next = [sticker, ...getRecentStickers().filter((s) => s.id !== sticker.id)].slice(0, 24);
    window.localStorage.setItem(RECENT_STICKERS_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

function normalizePack(pack: StickerPack): StickerPack {
  return {
    ...pack,
    coverStickerUrl: normalizeStorageUrl(pack.coverStickerUrl),
    stickers: pack.stickers?.map((s) => ({
      ...s,
      fileUrl: normalizeStorageUrl(s.fileUrl),
    })),
  };
}

export const stickersApi = {
  async getPackCoverUploadUrl(params: {
    contentType: AcceptedStickerMimeType;
    contentLength: number;
    spaceId?: string;
  }): Promise<StickerPresignedSlot> {
    return apiFetch<StickerPresignedSlot>('/api/core/sticker-packs/upload-url', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async confirmPackCreation(params: {
    name: string;
    coverStickerKey: string;
    ownerType?: 'user' | 'space';
    spaceId?: string;
  }): Promise<StickerPack> {
    const res = await apiFetch<{ pack: StickerPack }>('/api/core/sticker-packs/confirm', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return normalizePack(res.pack);
  },

  async listMyPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiFetch<{ packs: StickerPack[] }>(
      `/api/core/sticker-packs?includeStickers=${includeStickers ? '1' : '0'}`
    );
    return (res.packs || []).map(normalizePack);
  },

  async listSpacePacks(spaceId: string, includeStickers = true): Promise<StickerPack[]> {
    const res = await apiFetch<{ packs: StickerPack[] }>(
      `/api/core/sticker-packs?spaceId=${encodeURIComponent(spaceId)}&includeStickers=${includeStickers ? '1' : '0'}`
    );
    return (res.packs || []).map(normalizePack);
  },

  async listTrendingPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiFetch<{ packs: StickerPack[] }>(
      `/api/core/sticker-packs?scope=trending&includeStickers=${includeStickers ? '1' : '0'}`
    );
    return (res.packs || []).map(normalizePack);
  },

  async getPack(packId: string): Promise<{ pack: StickerPack; stickers: StickerItem[] }> {
    const res = await apiFetch<{ pack: StickerPack; stickers: StickerItem[] }>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}`
    );
    return {
      pack: normalizePack(res.pack),
      stickers: (res.stickers || []).map((s) => ({
        ...s,
        fileUrl: normalizeStorageUrl(s.fileUrl),
      })),
    };
  },

  async getStickerUploadUrl(
    packId: string,
    params: { contentType: AcceptedStickerMimeType; contentLength: number }
  ): Promise<StickerPresignedSlot> {
    return apiFetch<StickerPresignedSlot>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}/stickers/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
  },

  async confirmSticker(
    packId: string,
    params: { name: string; fileKey: string; width: number; height: number }
  ): Promise<StickerItem> {
    const res = await apiFetch<{ sticker: StickerItem }>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}/stickers/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
    return {
      ...res.sticker,
      fileUrl: normalizeStorageUrl(res.sticker.fileUrl),
    };
  },

  async deleteSticker(packId: string, stickerId: string): Promise<void> {
    await apiFetch<void>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}/stickers/${encodeURIComponent(stickerId)}`,
      { method: 'DELETE' }
    );
  },

  async deletePack(packId: string): Promise<void> {
    await apiFetch<void>(`/api/core/sticker-packs/${encodeURIComponent(packId)}`, {
      method: 'DELETE',
    });
  },

  async publishPack(packId: string, isPublic = true): Promise<StickerPack> {
    const res = await apiFetch<{ pack: StickerPack }>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}/publish`,
      {
        method: 'POST',
        body: JSON.stringify({ isPublic }),
      }
    );
    return normalizePack(res.pack);
  },
};
