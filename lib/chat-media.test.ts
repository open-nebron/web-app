import { describe, it, expect } from 'vitest';
import { encryptMediaBlob, decryptMediaBlob } from './chat-media';

describe('STAGE 2: E2E Media AES-GCM Encryption', () => {
  it('encrypts a Blob before upload and decrypts it back to identical bytes', async () => {
    const originalBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const file = new Blob([originalBytes], { type: 'video/mp4' });

    const { encryptedBlob, keyB64, ivB64 } = await encryptMediaBlob(file);
    expect(encryptedBlob.size).toBeGreaterThan(originalBytes.length);
    expect(keyB64.length).toBeGreaterThan(10);
    expect(ivB64.length).toBeGreaterThan(10);

    const decryptedBlob = await decryptMediaBlob(
      await encryptedBlob.arrayBuffer(),
      keyB64,
      ivB64,
      'video/mp4'
    );
    expect(decryptedBlob.type).toBe('video/mp4');
    const decryptedBytes = new Uint8Array(await decryptedBlob.arrayBuffer());
    expect(Array.from(decryptedBytes)).toEqual(Array.from(originalBytes));
  });
});
