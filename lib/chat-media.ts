import { apiFetch } from './api';
import type { ChatMessage } from './chat-types';

const MEDIA_CACHE_NAME = 'nebron-media-v1';
const messageFileKeyIndex = new Map<string, string>();

export function registerMessageMediaKey(messageId: string, fileKey?: string | null): void {
  if (messageId && fileKey) {
    messageFileKeyIndex.set(messageId, fileKey);
  }
}

export function getRegisteredMediaKey(messageId: string): string | undefined {
  return messageFileKeyIndex.get(messageId);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function encryptMediaBlob(
  file: Blob
): Promise<{ encryptedBlob: Blob; keyB64: string; ivB64: string }> {
  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = await file.arrayBuffer();
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  const rawKey = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  return {
    encryptedBlob: new Blob([ciphertext], { type: 'application/octet-stream' }),
    keyB64: bytesToBase64(rawKey),
    ivB64: bytesToBase64(iv),
  };
}

export async function decryptMediaBlob(
  encryptedBuffer: ArrayBuffer,
  keyB64: string,
  ivB64: string,
  mimeType: string
): Promise<Blob> {
  const rawKey = base64ToBytes(keyB64);
  const iv = base64ToBytes(ivB64);
  const key = await crypto.subtle.importKey(
    'raw',
    rawKey.buffer.slice(rawKey.byteOffset, rawKey.byteOffset + rawKey.byteLength) as ArrayBuffer,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer },
    key,
    encryptedBuffer
  );
  return new Blob([decrypted], { type: mimeType || 'application/octet-stream' });
}

function resolveDirectR2Url(rawUrl: string): string {
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    if (rawUrl.startsWith('http://localhost:9000/')) {
      return `${window.location.origin}/${rawUrl.slice('http://localhost:9000/'.length)}`;
    }
    if (rawUrl.startsWith('http://127.0.0.1:9000/')) {
      return `${window.location.origin}/${rawUrl.slice('http://127.0.0.1:9000/'.length)}`;
    }
  }
  return rawUrl;
}

export async function uploadChatMedia(params: {
  file: File;
  conversationId: string;
  isEncrypted: boolean;
  replyToId?: string;
  onProgress?: (percent: number) => void;
}): Promise<ChatMessage> {
  const { file, conversationId, isEncrypted, replyToId, onProgress } = params;
  const mimeType = file.type || 'application/octet-stream';

  let uploadBlob: Blob = file;
  let envelope: Record<string, unknown> | undefined;

  if (isEncrypted) {
    const enc = await encryptMediaBlob(file);
    uploadBlob = enc.encryptedBlob;
    envelope = {
      type: 'media-aes-gcm',
      ciphertext: JSON.stringify({ key: enc.keyB64, iv: enc.ivB64 }),
      iv: enc.ivB64,
    };
  }

  const uploadSize = uploadBlob.size;
  onProgress?.(2);

  const { uploadUrl, fileKey } = await apiFetch<{
    uploadUrl: string;
    fileKey: string;
    expiresIn: number;
  }>('/api/chat/media/reserve', {
    method: 'POST',
    body: JSON.stringify({
      fileSize: uploadSize,
      mimeType,
      isEncrypted,
    }),
  });

  try {
    const directUrl = resolveDirectR2Url(uploadUrl);
    if (onProgress && typeof XMLHttpRequest !== 'undefined') {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', directUrl, true);
        xhr.setRequestHeader('Content-Type', mimeType);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            const pct = Math.max(5, Math.min(98, Math.round((ev.loaded / ev.total) * 100)));
            onProgress(pct);
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress(99);
            resolve();
          } else {
            reject(new Error(`Direct upload failed (${xhr.status})`));
          }
        };
        xhr.onerror = () => reject(new Error('Network error during upload'));
        xhr.onabort = () => reject(new Error('Upload cancelled'));
        xhr.send(uploadBlob);
      });
    } else {
      const putRes = await fetch(directUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': mimeType,
        },
        body: uploadBlob,
      });
      if (!putRes.ok) {
        throw new Error(`Direct upload failed (${putRes.status})`);
      }
    }
  } catch (err) {
    await apiFetch('/api/chat/media/refund', {
      method: 'POST',
      body: JSON.stringify({ fileKey, fileSize: uploadSize }),
    }).catch(() => undefined);
    throw err;
  }

  const confirmRes = await apiFetch<{ ok: boolean; message: ChatMessage }>(
    '/api/chat/media/confirm',
    {
      method: 'POST',
      body: JSON.stringify({
        fileKey,
        fileSize: uploadSize,
        mimeType,
        isEncrypted,
        conversationId,
        replyToId,
        encrypted: isEncrypted,
        envelope,
      }),
    }
  );
  onProgress?.(100);

  if (confirmRes.message?.id) {
    registerMessageMediaKey(confirmRes.message.id, fileKey);
  }
  return confirmRes.message;
}

function getCacheRequestUrl(fileKey: string): string {
  return `https://nebron-media.local/${encodeURIComponent(fileKey)}`;
}

export async function getCachedMediaObjectUrl(params: {
  fileKey: string;
  mimeType?: string | null;
  isEncrypted?: boolean;
  envelope?: ChatMessage['envelope'];
}): Promise<string> {
  const { fileKey, mimeType, isEncrypted, envelope } = params;
  const cacheUrl = getCacheRequestUrl(fileKey);

  if (typeof caches !== 'undefined') {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    const cached = await cache.match(cacheUrl);
    if (cached) {
      const blob = await cached.blob();
      return URL.createObjectURL(blob);
    }
  }

  const { downloadUrl } = await apiFetch<{ downloadUrl: string }>(
    `/api/chat/media/url?fileKey=${encodeURIComponent(fileKey)}`
  );
  const res = await fetch(resolveDirectR2Url(downloadUrl));
  if (!res.ok) {
    throw new Error(`Media download failed (${res.status})`);
  }

  let finalBlob: Blob;
  if (isEncrypted && envelope?.ciphertext) {
    const parsed = JSON.parse(envelope.ciphertext) as { key?: string; iv?: string };
    if (parsed.key && parsed.iv) {
      const buf = await res.arrayBuffer();
      finalBlob = await decryptMediaBlob(
        buf,
        parsed.key,
        parsed.iv,
        mimeType || 'application/octet-stream'
      );
    } else {
      finalBlob = await res.blob();
    }
  } else {
    finalBlob = await res.blob();
  }

  if (typeof caches !== 'undefined') {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    await cache.put(
      cacheUrl,
      new Response(finalBlob, {
        headers: { 'Content-Type': mimeType || 'application/octet-stream' },
      })
    );
  }

  return URL.createObjectURL(finalBlob);
}

export async function evictCachedMedia(fileKey: string): Promise<void> {
  if (!fileKey || typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    await cache.delete(getCacheRequestUrl(fileKey));
  } catch {
    // Ignore cache eviction errors
  }
}
