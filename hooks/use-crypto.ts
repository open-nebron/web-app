'use client';

import { useCallback, useEffect, useRef } from 'react';
import { create } from 'zustand';
import { useAuthStore } from '@/lib/auth-store';
import { keysApi } from '@/lib/keys-api';
import {
  getCryptoClient,
  type CryptoRpcClient,
} from '@/lib/crypto/rpc';
import type {
  PeerVerificationState,
  SafetyNumberResult,
} from '@/lib/crypto/types';
import {
  inspectPeerIdentity,
  markPeerManuallyVerified,
  verifyPeerSafetyByQr,
} from '@/lib/crypto/safety-verification';

export const E2E_INITIALIZED_KEY = 'e2e_initialized';

export interface CryptoStoreState {
  status: 'idle' | 'initializing' | 'ready' | 'error';
  userId: string | null;
  deviceId: string | null;
  registrationId: number | null;
  identityPublicKey: string | null;
  signedPreKeyCreatedAt: number | null;
  oneTimePreKeyCount: number;
  error: string | null;
  setState: (patch: Partial<CryptoStoreState>) => void;
  resetStore: () => void;
}

export const useCryptoStore = create<CryptoStoreState>((set) => ({
  status: 'idle',
  userId: null,
  deviceId: null,
  registrationId: null,
  identityPublicKey: null,
  signedPreKeyCreatedAt: null,
  oneTimePreKeyCount: 0,
  error: null,
  setState: (patch) => set((prev) => ({ ...prev, ...patch })),
  resetStore: () =>
    set({
      status: 'idle',
      userId: null,
      deviceId: null,
      registrationId: null,
      identityPublicKey: null,
      signedPreKeyCreatedAt: null,
      oneTimePreKeyCount: 0,
      error: null,
    }),
}));

let activeInitPromise: Promise<void> | null = null;
let initializedForUserId: string | null = null;

/**
 * Awaits any in-flight crypto identity bootstrap and returns whether the worker
 * is ready for RPC operations (preventing "Crypto identity is not initialized" races).
 */
export async function waitForCryptoReady(): Promise<boolean> {
  if (activeInitPromise) {
    await activeInitPromise.catch(() => undefined);
  }
  return useCryptoStore.getState().status === 'ready';
}

async function bootstrapE2EForUser(
  userId: string,
  client: CryptoRpcClient
): Promise<void> {
  const store = useCryptoStore.getState();
  store.setState({ status: 'initializing', userId, error: null });

  try {
    const initRes = await client.init({ userId });

    if (!initRes.hasIdentity) {
      const publishPayload = await client.generateIdentity({ userId });
      await keysApi.publishKeys(publishPayload);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(E2E_INITIALIZED_KEY, 'true');
      }

      const afterInit = await client.init({ userId });
      useCryptoStore.getState().setState({
        status: 'ready',
        userId,
        deviceId: afterInit.deviceId,
        registrationId: afterInit.registrationId,
        identityPublicKey: afterInit.identityPublicKey,
        signedPreKeyCreatedAt: afterInit.signedPreKeyCreatedAt,
        oneTimePreKeyCount: afterInit.oneTimePreKeyCount,
        error: null,
      });
      return;
    }

    const spkCreatedAt = initRes.signedPreKeyCreatedAt;
    const otpCount = initRes.oneTimePreKeyCount;

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(E2E_INITIALIZED_KEY, 'true');
    }

    // Mark crypto ready IMMEDIATELY so chats open in 0ms without blocking on key-server network checks!
    useCryptoStore.getState().setState({
      status: 'ready',
      userId,
      deviceId: initRes.deviceId,
      registrationId: initRes.registrationId,
      identityPublicKey: initRes.identityPublicKey,
      signedPreKeyCreatedAt: spkCreatedAt,
      oneTimePreKeyCount: otpCount,
      error: null,
    });

    // Run device registration, signed prekey rotation, and OTP replenishment non-blocking in the background
    void (async () => {
      try {
        const ownDevicesRes = await keysApi.getMyDevices().catch(() => null);
        const isRegisteredOnServer = Boolean(
          ownDevicesRes?.devices?.some((d) => d.deviceId === initRes.deviceId)
        );
        if (!isRegisteredOnServer) {
          const bundle = await client.exportPublicBundle();
          await keysApi.publishKeys(bundle);
        }

        if (initRes.needsSignedPreKeyRotation) {
          const rotated = await client.rotateSignedPreKey();
          if (rotated.rotated && rotated.publishPayload) {
            await keysApi.publishKeys(rotated.publishPayload);
            useCryptoStore.getState().setState({ signedPreKeyCreatedAt: Date.now() });
          }
        }

        if (initRes.needsPreKeyReplenishment) {
          const rep = await client.replenishPreKeys();
          if (rep.replenished && rep.payload) {
            await keysApi.replenishPreKeys(rep.payload);
            useCryptoStore
              .getState()
              .setState({ oneTimePreKeyCount: otpCount + rep.payload.oneTimePreKeys.length });
          }
        }
      } catch {
        // Non-blocking background maintenance — retry on next boot
      }
    })();
  } catch (err) {
    useCryptoStore.getState().setState({
      status: 'error',
      userId,
      error: err instanceof Error ? err.message : 'Failed to initialize E2E keys',
    });
  }
}

/**
 * React hook initializing and exposing the dedicated E2E encryption crypto worker for the current user.
 */
export function useCrypto() {
  const user = useAuthStore((s) => s.user);
  const authStatus = useAuthStore((s) => s.status);
  const cryptoState = useCryptoStore();
  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      return;
    }

    if (authStatus === 'unauthenticated' || !user?.userId) {
      initializedForUserId = null;
      activeInitPromise = null;
      useCryptoStore.getState().resetStore();
      return;
    }

    if (authStatus !== 'authenticated') {
      return;
    }

    const client = getCryptoClient();

    if (!unsubRef.current) {
      unsubRef.current = client.onEvent((evt) => {
        if (evt.event === 'rotation_needed') {
          void waitForCryptoReady()
            .then((ready) => {
              if (!ready) return;
              return client.rotateSignedPreKey().then((res) => {
                if (res.rotated && res.publishPayload) {
                  return keysApi.publishKeys(res.publishPayload).then(() => {
                    useCryptoStore
                      .getState()
                      .setState({ signedPreKeyCreatedAt: Date.now() });
                  });
                }
              });
            })
            .catch(() => undefined);
        }
      });
    }

    if (initializedForUserId === user.userId) {
      return;
    }

    initializedForUserId = user.userId;
    activeInitPromise = bootstrapE2EForUser(user.userId, client);

    return () => {
      unsubRef.current?.();
      unsubRef.current = null;
    };
  }, [authStatus, user?.userId]);

  const getSafetyNumber = useCallback(
    async (
      peerUserId: string,
      peerIdentityPublicKey?: string
    ): Promise<SafetyNumberResult> => {
      const client = getCryptoClient();
      if (activeInitPromise) await activeInitPromise;

      let targetKey = peerIdentityPublicKey;
      if (!targetKey) {
        const res = await keysApi.getUserKeys(peerUserId);
        targetKey = res.devices[0]?.identityPublicKey;
      }
      if (!targetKey) {
        throw new Error('This user has not published an encryption identity key yet');
      }
      return client.getSafetyNumber({
        peerUserId,
        peerIdentityPublicKey: targetKey,
      });
    },
    []
  );

  const getOwnSafetyNumber = useCallback(async (): Promise<SafetyNumberResult | null> => {
    const state = useCryptoStore.getState();
    if (!state.userId || !state.identityPublicKey) return null;
    const client = getCryptoClient();
    return client.getSafetyNumber({
      peerUserId: state.userId,
      peerIdentityPublicKey: state.identityPublicKey,
    });
  }, []);

  const rotateSignedPreKeyNow = useCallback(async (): Promise<void> => {
    const client = getCryptoClient();
    const res = await client.rotateSignedPreKey({ force: true });
    if (res.rotated && res.publishPayload) {
      await keysApi.publishKeys(res.publishPayload);
      useCryptoStore.getState().setState({ signedPreKeyCreatedAt: Date.now() });
    }
  }, []);

  const resetEncryption = useCallback(async (): Promise<void> => {
    const userId = useAuthStore.getState().user?.userId;
    if (!userId) throw new Error('Must be authenticated to reset encryption keys');

    const client = getCryptoClient();
    useCryptoStore.getState().setState({ status: 'initializing', error: null });
    await client.reset();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(E2E_INITIALIZED_KEY);
    }

    const bundle = await client.generateIdentity({ userId });
    await keysApi.publishKeys(bundle);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(E2E_INITIALIZED_KEY, 'true');
    }

    const afterInit = await client.init({ userId });
    initializedForUserId = userId;
    useCryptoStore.getState().setState({
      status: 'ready',
      userId,
      deviceId: afterInit.deviceId,
      registrationId: afterInit.registrationId,
      identityPublicKey: afterInit.identityPublicKey,
      signedPreKeyCreatedAt: afterInit.signedPreKeyCreatedAt,
      oneTimePreKeyCount: afterInit.oneTimePreKeyCount,
      error: null,
    });
  }, []);

  const inspectPeerSafety = useCallback(async (peerUserId: string) => {
    const client = getCryptoClient();
    if (activeInitPromise) await activeInitPromise;
    return inspectPeerIdentity({ client, keysApi, peerUserId });
  }, []);

  const setPeerVerified = useCallback(
    async (params: {
      peerUserId: string;
      peerIdentityPublicKey: string;
      verified: boolean;
    }): Promise<PeerVerificationState> => {
      const client = getCryptoClient();
      if (activeInitPromise) await activeInitPromise;
      return markPeerManuallyVerified({ client, ...params });
    },
    []
  );

  const verifyPeerQr = useCallback(
    async (params: {
      peerUserId: string;
      peerIdentityPublicKey: string;
      scannedText: string;
    }) => {
      const client = getCryptoClient();
      if (activeInitPromise) await activeInitPromise;
      return verifyPeerSafetyByQr({ client, ...params });
    },
    []
  );

  const acknowledgeIdentityChange = useCallback(
    async (params: { peerUserId: string; peerIdentityPublicKey: string }) => {
      const client = getCryptoClient();
      if (activeInitPromise) await activeInitPromise;
      return client.acknowledgeIdentityChange(params);
    },
    []
  );

  return {
    ...cryptoState,
    client: typeof Worker !== 'undefined' ? getCryptoClient() : null,
    getSafetyNumber,
    getOwnSafetyNumber,
    rotateSignedPreKeyNow,
    resetEncryption,
    inspectPeerSafety,
    setPeerVerified,
    verifyPeerQr,
    acknowledgeIdentityChange,
  };
}
