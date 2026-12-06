import { apiFetch } from '@/lib/api';
import type {
  KeyBundlePublishPayload,
  KeyReplenishPayload,
  UserKeysResponse,
} from '@/lib/crypto/types';

/**
 * HTTP client for E2E key registration, lookup, prekey consumption, and replenishment.
 */
export const keysApi = {
  async publishKeys(payload: KeyBundlePublishPayload): Promise<void> {
    await apiFetch<void>('/api/core/keys/publish', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getUserKeys(userId: string): Promise<UserKeysResponse> {
    return apiFetch<UserKeysResponse>(
      `/api/core/keys/${encodeURIComponent(userId)}`
    );
  },

  async getUsersKeyStatus(
    userIds: string[]
  ): Promise<{ status: Record<string, boolean> }> {
    return apiFetch<{ status: Record<string, boolean> }>('/api/core/keys/status', {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    });
  },

  async markPreKeyConsumed(
    userId: string,
    deviceId: string,
    preKeyId: number
  ): Promise<void> {
    await apiFetch<void>(
      `/api/core/keys/${encodeURIComponent(userId)}/${encodeURIComponent(deviceId)}/prekey-consumed`,
      {
        method: 'POST',
        body: JSON.stringify({ preKeyId }),
      }
    );
  },

  async replenishPreKeys(payload: KeyReplenishPayload): Promise<void> {
    await apiFetch<void>('/api/core/keys/replenish', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getMyDevices(): Promise<{
    devices: Array<{
      deviceId: string;
      registrationId: number;
      identityPublicKey: string;
      preKeyCount: number;
      createdAt: string;
      updatedAt: string;
    }>;
  }> {
    return apiFetch('/api/core/keys/me/devices');
  },

  async removeDevice(deviceId: string): Promise<void> {
    await apiFetch<void>(`/api/core/keys/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
  },
};
