import type {
  CryptoWorkerEvent,
  CryptoWorkerMethod,
  CryptoWorkerRequest,
  CryptoWorkerResponse,
  DecryptResult,
  EncryptResult,
  GroupCiphertextEnvelope,
  GroupSenderKeyResult,
  InitResult,
  KeyBundlePublishPayload,
  KeyReplenishPayload,
  OfflineOutboxItem,
  PeerDeviceKeyBundle,
  PeerVerificationState,
  SafetyNumberResult,
  SignalCiphertextEnvelope,
} from '@/lib/crypto/types';
import type { LocalMessagePlaintext } from '@/lib/crypto/local-store';

export interface RpcWorkerTransport {
  postMessage: (message: unknown) => void;
  onmessage: ((event: MessageEvent<unknown>) => void) | null;
  onerror?: ((event: unknown) => void) | null;
  terminate?: () => void;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_RPC_TIMEOUT_MS = 15_000;

/**
 * Typed postMessage RPC bridge communicating with the dedicated crypto Web Worker.
 * Only public keys, encrypted envelopes, plaintext messages, and status metadata cross this boundary.
 */
export class CryptoRpcClient {
  private readonly transport: RpcWorkerTransport;
  private readonly pending = new Map<string, PendingRequest>();
  private readonly eventListeners = new Set<(evt: CryptoWorkerEvent) => void>();
  private readonly timeoutMs: number;
  private seq = 0;

  constructor(
    transport?: RpcWorkerTransport,
    timeoutMs: number = DEFAULT_RPC_TIMEOUT_MS
  ) {
    if (transport) {
      this.transport = transport;
    } else if (typeof Worker !== 'undefined') {
      this.transport = new Worker(
        new URL('./worker.ts', import.meta.url),
        { type: 'module' }
      ) as unknown as RpcWorkerTransport;
    } else {
      throw new Error(
        'Web Worker API unavailable; provide a custom transport in non-browser environments'
      );
    }

    this.timeoutMs = timeoutMs;
    this.transport.onmessage = (event) => {
      this.handleIncoming(event.data);
    };
    this.transport.onerror = (err) => {
      const message =
        err instanceof Error
          ? err.message
          : 'Crypto Web Worker encountered a fatal error';
      for (const [id, entry] of this.pending.entries()) {
        clearTimeout(entry.timer);
        entry.reject(new Error(message));
        this.pending.delete(id);
      }
    };
  }

  private handleIncoming(data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const msg = data as Partial<CryptoWorkerResponse> &
      Partial<CryptoWorkerEvent>;

    if (typeof msg.event === 'string') {
      for (const listener of this.eventListeners) {
        listener(msg as CryptoWorkerEvent);
      }
      return;
    }

    if (typeof msg.id !== 'string') return;
    const pending = this.pending.get(msg.id);
    if (!pending) return;

    this.pending.delete(msg.id);
    clearTimeout(pending.timer);

    if (msg.ok) {
      pending.resolve(msg.result);
    } else {
      pending.reject(new Error(msg.error ?? 'Crypto worker RPC failed'));
    }
  }

  onEvent(listener: (evt: CryptoWorkerEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  call<T = unknown>(
    method: CryptoWorkerMethod,
    params: Record<string, unknown> = {}
  ): Promise<T> {
    const id = `rpc_${++this.seq}_${Date.now()}`;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Crypto RPC call "${method}" timed out`));
      }, this.timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });

      const req: CryptoWorkerRequest = { id, method, params };
      this.transport.postMessage(req);
    });
  }

  init(params: { userId?: string } = {}): Promise<InitResult> {
    return this.call<InitResult>('init', params);
  }

  generateIdentity(
    params: { userId?: string; deviceId?: string; preKeyCount?: number } = {}
  ): Promise<KeyBundlePublishPayload> {
    return this.call<KeyBundlePublishPayload>('generateIdentity', params);
  }

  exportPublicBundle(): Promise<KeyBundlePublishPayload> {
    return this.call<KeyBundlePublishPayload>('exportPublicBundle', {});
  }

  hasSession(params: {
    peerUserId: string;
    peerDeviceId: string;
  }): Promise<boolean> {
    return this.call<boolean>('hasSession', params);
  }

  establishSession(params: {
    peerUserId: string;
    peerBundle: PeerDeviceKeyBundle;
  }): Promise<{ established: boolean; consumedOneTimePreKeyId?: number }> {
    return this.call('establishSession', params);
  }

  encrypt(params: {
    recipientUserId: string;
    plaintext: string;
    peerBundle?: PeerDeviceKeyBundle;
    recipientDeviceId?: string;
  }): Promise<EncryptResult> {
    return this.call<EncryptResult>('encrypt', params);
  }

  decrypt(params: {
    senderUserId: string;
    envelope: SignalCiphertextEnvelope;
  }): Promise<DecryptResult> {
    return this.call<DecryptResult>('decrypt', params);
  }

  createGroupSenderKey(params: {
    groupId: string;
    distributionId?: string;
  }): Promise<GroupSenderKeyResult> {
    return this.call<GroupSenderKeyResult>('createGroupSenderKey', params);
  }

  processGroupSenderKey(params: {
    groupId: string;
    senderUserId: string;
    senderDeviceId: string;
    distributionId: string;
    distributionMessage: string;
  }): Promise<void> {
    return this.call<void>('processGroupSenderKey', params);
  }

  encryptGroup(params: {
    groupId: string;
    plaintext: string;
  }): Promise<GroupCiphertextEnvelope> {
    return this.call<GroupCiphertextEnvelope>('encryptGroup', params);
  }

  decryptGroup(params: {
    groupId: string;
    senderUserId: string;
    envelope: GroupCiphertextEnvelope;
  }): Promise<{ plaintext: string }> {
    return this.call<{ plaintext: string }>('decryptGroup', params);
  }

  getSafetyNumber(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<SafetyNumberResult> {
    return this.call<SafetyNumberResult>('getSafetyNumber', params);
  }

  verifySafetyNumber(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
    scannedBase64: string;
  }): Promise<boolean> {
    return this.call<boolean>('verifySafetyNumber', params);
  }

  checkPeerIdentity(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<PeerVerificationState> {
    return this.call<PeerVerificationState>('checkPeerIdentity', params);
  }

  getPeerVerification(params: {
    peerUserId: string;
  }): Promise<PeerVerificationState | null> {
    return this.call<PeerVerificationState | null>('getPeerVerification', params);
  }

  setPeerVerified(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
    verified: boolean;
  }): Promise<PeerVerificationState> {
    return this.call<PeerVerificationState>('setPeerVerified', params);
  }

  acknowledgeIdentityChange(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<PeerVerificationState> {
    return this.call<PeerVerificationState>('acknowledgeIdentityChange', params);
  }

  rotateSignedPreKey(
    params: { force?: boolean; now?: number } = {}
  ): Promise<{ rotated: boolean; publishPayload?: KeyBundlePublishPayload }> {
    return this.call('rotateSignedPreKey', params);
  }

  replenishPreKeys(
    params: {
      minPoolSize?: number;
      batchSize?: number;
      serverPoolCount?: number;
    } = {}
  ): Promise<{ replenished: boolean; payload?: KeyReplenishPayload }> {
    return this.call('replenishPreKeys', params);
  }

  storeLocalMessage(message: LocalMessagePlaintext): Promise<void> {
    return this.call<void>(
      'storeLocalMessage',
      message as unknown as Record<string, unknown>
    );
  }

  loadLocalMessage(messageId: string): Promise<LocalMessagePlaintext | null> {
    return this.call<LocalMessagePlaintext | null>('loadLocalMessage', {
      messageId,
    });
  }

  loadConversationLocalMessages(
    conversationId: string
  ): Promise<LocalMessagePlaintext[]> {
    return this.call<LocalMessagePlaintext[]>(
      'loadConversationLocalMessages',
      { conversationId }
    );
  }

  deleteLocalMessage(messageId: string): Promise<void> {
    return this.call<void>('deleteLocalMessage', { messageId });
  }

  searchLocalMessages(params: {
    conversationId: string;
    query: string;
  }): Promise<LocalMessagePlaintext[]> {
    return this.call<LocalMessagePlaintext[]>('searchLocalMessages', params);
  }

  enqueueOfflineMessage(item: OfflineOutboxItem): Promise<void> {
    return this.call<void>(
      'enqueueOfflineMessage',
      item as unknown as Record<string, unknown>
    );
  }

  listOfflineMessages(
    params: { conversationId?: string } = {}
  ): Promise<OfflineOutboxItem[]> {
    return this.call<OfflineOutboxItem[]>('listOfflineMessages', params);
  }

  removeOfflineMessage(clientId: string): Promise<void> {
    return this.call<void>('removeOfflineMessage', { clientId });
  }

  reset(): Promise<void> {
    return this.call<void>('reset');
  }

  terminate(): void {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('Crypto worker terminated'));
      this.pending.delete(id);
    }
    this.transport.onmessage = null;
    this.transport.onerror = null;
    this.transport.terminate?.();
  }
}

let sharedClient: CryptoRpcClient | null = null;

export function getCryptoClient(): CryptoRpcClient {
  if (!sharedClient) {
    sharedClient = new CryptoRpcClient();
  }
  return sharedClient;
}

export function resetSharedCryptoClient(): void {
  if (sharedClient) {
    sharedClient.terminate();
    sharedClient = null;
  }
}
