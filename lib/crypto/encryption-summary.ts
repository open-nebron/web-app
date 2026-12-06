import type { ChatMessage } from '@/lib/chat-types';

export type HeaderLockState = 'encrypted' | 'partial' | 'plaintext';

export interface MinimalPeerKeySummary {
  mode: 'encrypted' | 'partial' | 'plaintext';
}

export function computeConversationEncryptionSummary(
  messages: ChatMessage[],
  peerKeySummary?: MinimalPeerKeySummary | null
): {
  state: HeaderLockState;
  totalRecent: number;
  encryptedCount: number;
  partialCount: number;
  unencryptedCount: number;
} {
  const relevant = messages
    .filter((m) => !m.deleted && m.kind !== 'system')
    .slice(0, 20);

  let encryptedCount = 0;
  let partialCount = 0;
  let unencryptedCount = 0;

  for (const m of relevant) {
    const status = m.encryptionStatus ?? (m.encrypted ? 'encrypted' : 'plaintext');
    if (status === 'encrypted') {
      encryptedCount += 1;
    } else if (status === 'partial') {
      partialCount += 1;
    } else {
      unencryptedCount += 1;
    }
  }

  let state: HeaderLockState = 'encrypted';
  if (relevant.length === 0) {
    state = peerKeySummary?.mode ?? 'plaintext';
  } else if (partialCount > 0 || (encryptedCount > 0 && unencryptedCount > 0)) {
    state = 'partial';
  } else if (encryptedCount === relevant.length) {
    state = 'encrypted';
  } else {
    state = 'plaintext';
  }

  return {
    state,
    totalRecent: relevant.length,
    encryptedCount,
    partialCount,
    unencryptedCount,
  };
}
