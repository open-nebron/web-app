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
  description?: string;
  coverStickerKey: string;
  coverStickerUrl: string;
  isPublic: boolean;
  shareCode?: string | null;
  usageCount: number;
  installCount?: number;
  isSaved?: boolean;
  isOwner?: boolean;
  stickerCount?: number;
  stickers?: StickerItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StickerInspectInfo {
  sticker: StickerItem;
  pack: StickerPack;
  canUse: boolean;
  canSavePack: boolean;
  canSharePack: boolean;
  isOwner: boolean;
  isSaved: boolean;
  isFavorited: boolean;
}

export interface FavoriteStickerEntry {
  sticker: StickerItem;
  pack: {
    id: string;
    name: string;
    isPublic: boolean;
    shareCode: string | null;
  };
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

function normalizeStickerItem(s: StickerItem): StickerItem {
  return {
    ...s,
    fileUrl: normalizeStorageUrl(s.fileUrl),
  };
}

function normalizePack(pack: StickerPack): StickerPack {
  return {
    ...pack,
    coverStickerUrl: pack.coverStickerUrl ? normalizeStorageUrl(pack.coverStickerUrl) : '',
    stickers: pack.stickers?.map(normalizeStickerItem),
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
    description?: string;
    isPublic?: boolean;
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

  async createPack(params: {
    title: string;
    description?: string;
    isPublic?: boolean;
  }): Promise<StickerPack> {
    const res = await apiFetch<{ pack: StickerPack }>('/api/core/sticker-packs', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return normalizePack(res.pack);
  },

  async updatePack(
    packId: string,
    params: { name?: string; description?: string; isPublic?: boolean }
  ): Promise<StickerPack> {
    const res = await apiFetch<{ pack: StickerPack }>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(params),
      }
    );
    return normalizePack(res.pack);
  },

  async listMyPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiFetch<{ packs: StickerPack[] }>(
      `/api/core/sticker-packs?includeStickers=${includeStickers ? '1' : '0'}`
    );
    return (res.packs || []).map(normalizePack);
  },

  async listSavedPacks(includeStickers = true): Promise<StickerPack[]> {
    const res = await apiFetch<{ packs: StickerPack[] }>(
      `/api/core/sticker-packs?scope=saved&includeStickers=${includeStickers ? '1' : '0'}`
    );
    return (res.packs || []).map(normalizePack);
  },

  async listSpacePacks(spaceId: string, includeStickers = true): Promise<StickerPack[]> {
    const res = await apiFetch<{ packs: StickerPack[] }>(
      `/api/core/sticker-packs?spaceId=${encodeURIComponent(spaceId)}&includeStickers=${includeStickers ? '1' : '0'}`
    );
    return (res.packs || []).map(normalizePack);
  },

  async listTrendingPacks(includeStickers = true, query?: string): Promise<StickerPack[]> {
    const q = query?.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';
    const res = await apiFetch<{ packs: StickerPack[] }>(
      `/api/core/sticker-packs?scope=trending&includeStickers=${includeStickers ? '1' : '0'}${q}`
    );
    return (res.packs || []).map(normalizePack);
  },

  async getPack(packId: string): Promise<{
    pack: StickerPack;
    stickers: StickerItem[];
    isSaved?: boolean;
    isOwner?: boolean;
  }> {
    const res = await apiFetch<{
      pack: StickerPack;
      stickers: StickerItem[];
      isSaved?: boolean;
      isOwner?: boolean;
    }>(`/api/core/sticker-packs/${encodeURIComponent(packId)}`);
    return {
      pack: normalizePack(res.pack),
      stickers: (res.stickers || []).map(normalizeStickerItem),
      isSaved: res.isSaved,
      isOwner: res.isOwner,
    };
  },

  async getSharedPack(code: string): Promise<{
    pack: StickerPack;
    stickers: StickerItem[];
    isSaved: boolean;
    isOwner: boolean;
  }> {
    const res = await apiFetch<{
      pack: StickerPack;
      stickers: StickerItem[];
      isSaved: boolean;
      isOwner: boolean;
    }>(`/api/core/sticker-packs/shared/${encodeURIComponent(code.trim())}`);
    return {
      pack: normalizePack(res.pack),
      stickers: (res.stickers || []).map(normalizeStickerItem),
      isSaved: res.isSaved,
      isOwner: res.isOwner,
    };
  },

  async sharePack(packId: string): Promise<{
    shareCode: string;
    sharePath: string;
    pack: StickerPack;
  }> {
    const res = await apiFetch<{ shareCode: string; sharePath: string; pack: StickerPack }>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}/share`,
      { method: 'POST', body: JSON.stringify({}) }
    );
    return {
      ...res,
      pack: normalizePack(res.pack),
    };
  },

  async savePack(packId: string): Promise<{ pack: StickerPack; isSaved: boolean }> {
    const res = await apiFetch<{ pack: StickerPack; isSaved: boolean }>(
      `/api/core/sticker-packs/${encodeURIComponent(packId)}/save`,
      { method: 'POST', body: JSON.stringify({}) }
    );
    return { pack: normalizePack(res.pack), isSaved: res.isSaved };
  },

  async saveSharedPack(code: string): Promise<{ pack: StickerPack; isSaved: boolean }> {
    const res = await apiFetch<{ pack: StickerPack; isSaved: boolean }>(
      `/api/core/sticker-packs/shared/${encodeURIComponent(code.trim())}/save`,
      { method: 'POST', body: JSON.stringify({}) }
    );
    return { pack: normalizePack(res.pack), isSaved: res.isSaved };
  },

  async unsavePack(packId: string): Promise<void> {
    await apiFetch<void>(`/api/core/sticker-packs/${encodeURIComponent(packId)}/save`, {
      method: 'DELETE',
    });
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
    return normalizeStickerItem(res.sticker);
  },

  async getStickerInfo(stickerId: string): Promise<StickerInspectInfo> {
    const res = await apiFetch<StickerInspectInfo>(
      `/api/core/stickers/${encodeURIComponent(stickerId)}/info`
    );
    return {
      ...res,
      sticker: normalizeStickerItem(res.sticker),
      pack: normalizePack(res.pack),
    };
  },

  async listFavorites(): Promise<FavoriteStickerEntry[]> {
    const res = await apiFetch<{ favorites: FavoriteStickerEntry[] }>(
      '/api/core/stickers/favorites'
    );
    return (res.favorites || []).map((f) => ({
      ...f,
      sticker: normalizeStickerItem(f.sticker),
    }));
  },

  async addFavorite(stickerId: string): Promise<{ sticker: StickerItem }> {
    const res = await apiFetch<{ sticker: StickerItem }>(
      `/api/core/stickers/${encodeURIComponent(stickerId)}/favorite`,
      { method: 'POST', body: JSON.stringify({}) }
    );
    return { sticker: normalizeStickerItem(res.sticker) };
  },

  async removeFavorite(stickerId: string): Promise<void> {
    await apiFetch<void>(`/api/core/stickers/${encodeURIComponent(stickerId)}/favorite`, {
      method: 'DELETE',
    });
  },

  async copyStickerToPack(
    stickerId: string,
    params: { targetPackId?: string; newPackName?: string; newPackIsPublic?: boolean; name?: string }
  ): Promise<{ sticker: StickerItem; pack: StickerPack }> {
    const res = await apiFetch<{ sticker: StickerItem; pack: StickerPack }>(
      `/api/core/stickers/${encodeURIComponent(stickerId)}/copy`,
      { method: 'POST', body: JSON.stringify(params) }
    );
    return {
      sticker: normalizeStickerItem(res.sticker),
      pack: normalizePack(res.pack),
    };
  },

  async searchStickers(
    query: string,
    limit = 40
  ): Promise<Array<StickerItem & { packName: string; isPublic: boolean; shareCode: string | null }>> {
    if (!query.trim()) return [];
    const res = await apiFetch<{
      stickers: Array<StickerItem & { packName: string; isPublic: boolean; shareCode: string | null }>;
    }>(`/api/core/stickers/search?q=${encodeURIComponent(query.trim())}&limit=${limit}`);
    return (res.stickers || []).map((s) => ({
      ...normalizeStickerItem(s),
      packName: s.packName,
      isPublic: s.isPublic,
      shareCode: s.shareCode,
    }));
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
