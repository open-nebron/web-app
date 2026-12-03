import QRCode from 'qrcode';
import type { DmKeysApi } from '@/lib/crypto/dm-e2e';
import type {
  PeerVerificationState,
  SafetyNumberResult,
} from '@/lib/crypto/types';

export interface SafetyVerificationClient {
  getSafetyNumber(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<SafetyNumberResult>;
  verifySafetyNumber(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
    scannedBase64: string;
  }): Promise<boolean>;
  checkPeerIdentity(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<PeerVerificationState>;
  getPeerVerification(params: {
    peerUserId: string;
  }): Promise<PeerVerificationState | null>;
  setPeerVerified(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
    verified: boolean;
  }): Promise<PeerVerificationState>;
  acknowledgeIdentityChange(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<PeerVerificationState>;
}

/**
 * Encodes a Signal scannable safety fingerprint into a canonical Nebron QR string.
 */
export function encodeSafetyQrPayload(params: {
  peerUserId: string;
  scannableBase64: string;
}): string {
  return `nebron://safety-number?peer=${encodeURIComponent(params.peerUserId)}&fp=${encodeURIComponent(params.scannableBase64)}`;
}

/**
 * Parses either a canonical `nebron://safety-number` URI or raw base64 Signal fingerprint.
 */
export function decodeSafetyQrPayload(
  rawInput: string
): { scannableBase64: string; peerUserId?: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('nebron://safety-number')) {
    try {
      const normalized = trimmed.replace(/^nebron:\/\//, 'https://local/');
      const url = new URL(normalized);
      const fp = url.searchParams.get('fp');
      const peer = url.searchParams.get('peer') || undefined;
      if (!fp) return null;
      return { scannableBase64: fp, peerUserId: peer };
    } catch {
      return null;
    }
  }

  return { scannableBase64: trimmed };
}

/**
 * Generates an SVG/PNG data URL encoding the Signal scannable safety number fingerprint.
 */
export async function generateSafetyQrDataUrl(params: {
  peerUserId: string;
  scannableBase64: string;
  width?: number;
}): Promise<string> {
  const payload = encodeSafetyQrPayload({
    peerUserId: params.peerUserId,
    scannableBase64: params.scannableBase64,
  });
  return QRCode.toDataURL(payload, {
    width: params.width ?? 220,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

/**
 * Fetches peer's current primary identity key and evaluates identity-change / verification state in IndexedDB.
 */
export async function inspectPeerIdentity(params: {
  client: SafetyVerificationClient | null;
  keysApi: Pick<DmKeysApi, 'getUserKeys'>;
  peerUserId: string;
}): Promise<{
  peerIdentityPublicKey: string;
  safetyNumber: SafetyNumberResult;
  verification: PeerVerificationState;
}> {
  const { client, keysApi, peerUserId } = params;
  if (!client) {
    throw new Error('Encryption worker is not initialized on this device');
  }

  const res = await keysApi.getUserKeys(peerUserId);
  const peerKey = res.devices?.[0]?.identityPublicKey;
  if (!peerKey) {
    throw new Error('This user has not published an encryption identity key yet');
  }

  const [safetyNumber, verification] = await Promise.all([
    client.getSafetyNumber({
      peerUserId,
      peerIdentityPublicKey: peerKey,
    }),
    client.checkPeerIdentity({
      peerUserId,
      peerIdentityPublicKey: peerKey,
    }),
  ]);

  return {
    peerIdentityPublicKey: peerKey,
    safetyNumber,
    verification,
  };
}

/**
 * Verifies a scanned/pasted QR safety code against the peer's Signal identity and marks verified if valid.
 */
export async function verifyPeerSafetyByQr(params: {
  client: SafetyVerificationClient | null;
  peerUserId: string;
  peerIdentityPublicKey: string;
  scannedText: string;
}): Promise<{ matched: boolean; verification: PeerVerificationState | null }> {
  const { client, peerUserId, peerIdentityPublicKey, scannedText } = params;
  if (!client) {
    throw new Error('Encryption worker is not initialized on this device');
  }

  const decoded = decodeSafetyQrPayload(scannedText);
  if (!decoded) {
    return { matched: false, verification: null };
  }

  let matched = false;
  try {
    matched = await client.verifySafetyNumber({
      peerUserId,
      peerIdentityPublicKey,
      scannedBase64: decoded.scannableBase64,
    });
  } catch {
    matched = false;
  }

  if (!matched) {
    const existing = await client.getPeerVerification({ peerUserId });
    return { matched: false, verification: existing };
  }

  const verification = await client.setPeerVerified({
    peerUserId,
    peerIdentityPublicKey,
    verified: true,
  });
  return { matched: true, verification };
}

/**
 * Manually marks or clears a peer's safety verification state in local IndexedDB.
 */
export async function markPeerManuallyVerified(params: {
  client: SafetyVerificationClient | null;
  peerUserId: string;
  peerIdentityPublicKey: string;
  verified: boolean;
}): Promise<PeerVerificationState> {
  const { client, peerUserId, peerIdentityPublicKey, verified } = params;
  if (!client) {
    throw new Error('Encryption worker is not initialized on this device');
  }
  return client.setPeerVerified({
    peerUserId,
    peerIdentityPublicKey,
    verified,
  });
}
