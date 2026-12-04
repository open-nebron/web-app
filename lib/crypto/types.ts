export interface SignedPreKeyPublic {
  id: number;
  publicKey: string;
  signature: string;
}

export interface OneTimePreKeyPublic {
  id: number;
  publicKey: string;
}

export interface KyberPreKeyPublic {
  id: number;
  publicKey: string;
  signature: string;
}

export interface KeyBundlePublishPayload {
  deviceId: string;
  identityPublicKey: string;
  signedPreKey: SignedPreKeyPublic;
  oneTimePreKeys: OneTimePreKeyPublic[];
  kyberPreKey: KyberPreKeyPublic;
  registrationId: number;
}

export interface PeerDeviceKeyBundle {
  deviceId: string;
  identityPublicKey: string;
  signedPreKey: SignedPreKeyPublic;
  oneTimePreKeys: OneTimePreKeyPublic[];
  kyberPreKey: KyberPreKeyPublic;
  registrationId: number;
}

export interface UserKeysResponse {
  devices: PeerDeviceKeyBundle[];
}

export interface KeyReplenishPayload {
  deviceId: string;
  oneTimePreKeys: OneTimePreKeyPublic[];
}

export interface SignalCiphertextEnvelope {
  type: number;
  ciphertext: string;
  senderDeviceId: string;
}

export interface MultiDeviceCiphertextEnvelope {
  deviceId: string;
  recipientUserId?: string;
  envelope: SignalCiphertextEnvelope;
}

export interface OfflineOutboxItem {
  clientId: string;
  conversationId: string;
  encrypted: boolean;
  body?: string | null;
  envelopes?: MultiDeviceCiphertextEnvelope[];
  envelope?: SignalCiphertextEnvelope | GroupCiphertextEnvelope;
  groupEncrypted?: boolean;
  peerUserId?: string;
  memberUserIds?: string[];
  needsEncryptionOnFlush?: boolean;
  replyToId?: string;
  forwardOf?: { messageId: string; conversationId: string; senderId?: string };
  createdAt: string;
}

export interface GroupCiphertextEnvelope {
  type: 'sender_key';
  distributionId: string;
  senderDeviceId: string;
  ciphertext: string;
}

export interface EncryptedLocalPayload {
  iv: Uint8Array;
  ciphertext: Uint8Array;
}

export interface StoredLocalMessageRecord {
  id: string;
  conversationId: string;
  deviceId: string;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
  createdAt: number;
}

export interface SafetyNumberResult {
  displayable: string;
  formatted: string;
  scannableBase64: string;
}

export interface PeerVerificationState {
  peerUserId: string;
  identityPublicKey: string;
  verified: boolean;
  verifiedAt: number | null;
  identityChanged: boolean;
  previousIdentityPublicKey?: string;
  safetyNumberDisplayable?: string;
}

export interface InitResult {
  initialized: boolean;
  hasIdentity: boolean;
  deviceId: string | null;
  registrationId: number | null;
  identityPublicKey: string | null;
  signedPreKeyCreatedAt: number | null;
  oneTimePreKeyCount: number;
  needsSignedPreKeyRotation: boolean;
  needsPreKeyReplenishment: boolean;
}

export interface EncryptResult {
  envelope: SignalCiphertextEnvelope;
  needsPreKeyReplenishment: boolean;
  needsSignedPreKeyRotation: boolean;
}

export interface DecryptResult {
  plaintext: string;
  oneTimePreKeyId?: number;
  kyberPreKeyId?: number;
  signedPreKeyId?: number;
}

export interface GroupSenderKeyResult {
  distributionId: string;
  senderDeviceId: string;
  distributionMessage: string;
}

export type CryptoWorkerMethod =
  | 'init'
  | 'generateIdentity'
  | 'exportPublicBundle'
  | 'hasSession'
  | 'establishSession'
  | 'encrypt'
  | 'decrypt'
  | 'createGroupSenderKey'
  | 'processGroupSenderKey'
  | 'encryptGroup'
  | 'decryptGroup'
  | 'getSafetyNumber'
  | 'verifySafetyNumber'
  | 'checkPeerIdentity'
  | 'getPeerVerification'
  | 'setPeerVerified'
  | 'acknowledgeIdentityChange'
  | 'rotateSignedPreKey'
  | 'replenishPreKeys'
  | 'storeLocalMessage'
  | 'loadLocalMessage'
  | 'loadConversationLocalMessages'
  | 'searchLocalMessages'
  | 'enqueueOfflineMessage'
  | 'listOfflineMessages'
  | 'removeOfflineMessage'
  | 'deleteLocalMessage'
  | 'reset';

export interface CryptoWorkerRequest {
  id: string;
  method: CryptoWorkerMethod;
  params?: Record<string, unknown>;
}

export interface CryptoWorkerResponse {
  id: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

export interface CryptoWorkerEvent {
  event: 'rotation_needed' | 'replenish_needed';
  payload?: unknown;
}
