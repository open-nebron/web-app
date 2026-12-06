import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  buildPeerKeySummary,
  getPeerKeyStatus,
  invalidatePeerKeyCache,
} from './peer-keys';
import { computeConversationEncryptionSummary } from '@/lib/crypto/encryption-summary';
import { decryptGroupChatMessages } from '@/lib/crypto/group-e2e';
import type { ChatMessage } from '@/lib/chat-types';

describe('STAGE AUTOE2E-1: Client Default-On E2E & Degraded Fallback', () => {
  beforeEach(() => {
    invalidatePeerKeyCache();
    vi.restoreAllMocks();
  });

  it('removes E2E opt-in banner and confirm modal from chat UI components', () => {
    const convPagePath = path.resolve(
      process.cwd(),
      'app/(app)/chat/[conversationId]/page.tsx'
    );
    const spaceSettingsPath = path.resolve(
      process.cwd(),
      'app/(app)/spaces/[spaceId]/settings/page.tsx'
    );
    const convSrc = fs.readFileSync(convPagePath, 'utf8');
    const settingsSrc = fs.readFileSync(spaceSettingsPath, 'utf8');

    expect(convSrc).not.toMatch(/e2e-available-banner/);
    expect(convSrc).not.toMatch(/Enable End-to-End Encryption\?/);
    expect(convSrc).not.toMatch(/End-to-end encryption available/);
    expect(settingsSrc).not.toMatch(/space-enable-encryption-btn/);
  });

  it('computes header lock indicator state accurately from recent messages and peer keys', () => {
    const keyedSummary = buildPeerKeySummary(['u2'], { u2: true });
    const partialSummary = buildPeerKeySummary(['u2', 'u3'], { u2: true, u3: false });
    const unkeyedSummary = buildPeerKeySummary(['u2'], { u2: false });

    const encMsg = {
      id: 'm1',
      conversationId: 'c1',
      senderId: 'u1',
      body: 'hi',
      createdAt: '2026-12-06T00:00:00Z',
      editedAt: null,
      deleted: false,
      encrypted: true,
      encryptionStatus: 'encrypted' as const,
    } satisfies ChatMessage;

    const plainMsg = {
      ...encMsg,
      id: 'm2',
      encrypted: false,
      encryptionStatus: 'plaintext' as const,
    } satisfies ChatMessage;

    const partialMsg = {
      ...encMsg,
      id: 'm3',
      encryptionStatus: 'partial' as const,
    } satisfies ChatMessage;

    expect(computeConversationEncryptionSummary([encMsg], keyedSummary).state).toBe('encrypted');
    expect(computeConversationEncryptionSummary([encMsg, plainMsg], keyedSummary)).toMatchObject({
      state: 'partial',
      encryptedCount: 1,
      unencryptedCount: 1,
    });
    expect(computeConversationEncryptionSummary([partialMsg], partialSummary).state).toBe('partial');
    expect(computeConversationEncryptionSummary([plainMsg], unkeyedSummary).state).toBe('plaintext');
    expect(computeConversationEncryptionSummary([], keyedSummary).state).toBe('encrypted');
    expect(computeConversationEncryptionSummary([], unkeyedSummary).state).toBe('plaintext');
  });

  it('tracks keyed vs unkeyed members and silently auto-upgrades when missing member publishes keys', async () => {
    let userCKeys = false;
    const mockKeysApi = {
      getUsersKeyStatus: vi.fn(async (ids: string[]) => {
        const status: Record<string, boolean> = {};
        for (const id of ids) {
          status[id] = id === 'u2' ? true : id === 'u3' ? userCKeys : false;
        }
        return { status };
      }),
      getUserKeys: vi.fn(async () => ({ devices: [] })),
    };

    const initial = await getPeerKeyStatus(['u2', 'u3'], { keysApiClient: mockKeysApi });
    expect(initial.mode).toBe('partial');
    expect(initial.withKeys).toEqual(['u2']);
    expect(initial.withoutKeys).toEqual(['u3']);

    // Simulate u3 opening the app & publishing keys
    userCKeys = true;
    invalidatePeerKeyCache('u3');

    const upgraded = await getPeerKeyStatus(['u2', 'u3'], {
      bypassUnkeyedCache: true,
      keysApiClient: mockKeysApi,
    });
    expect(upgraded.mode).toBe('encrypted');
    expect(upgraded.withKeys).toEqual(['u2', 'u3']);
    expect(upgraded.withoutKeys).toEqual([]);
  });

  it('preserves plaintext body for unkeyed recipients in partial group messages without overwriting with decrypt error', async () => {
    const partialMsg: ChatMessage = {
      id: 'msg-partial-1',
      conversationId: 'grp-1',
      senderId: 'u1',
      body: 'Readable for unkeyed member',
      createdAt: '2026-12-06T00:00:00Z',
      editedAt: null,
      deleted: false,
      encrypted: true,
      encryptionStatus: 'partial',
      recipientEncryption: [
        { userId: 'u2', encrypted: true },
        { userId: 'u3', encrypted: false },
      ],
      envelope: {
        type: 'sender_key',
        ciphertext: 'cipher',
        senderDeviceId: 'dev-1',
        distributionId: 'dist-1',
      },
    };

    const out = await decryptGroupChatMessages({
      client: null,
      chatApi: {
        publishSenderKeyDistributions: async () => ({}),
        getSenderKeyDistributions: async () => [],
      },
      currentUserId: 'u3',
      conversationId: 'grp-1',
      messages: [partialMsg],
    });

    expect(out).toHaveLength(1);
    expect(out[0].body).toBe('Readable for unkeyed member');
    expect(out[0].decryptionError).toBe(false);
  });

  it('includes Encrypt Failure Dialog copy with Retry, Send unencrypted, and Cancel options', () => {
    const dlgPath = path.resolve(
      process.cwd(),
      'components/chat/encryption-failure-dialog.tsx'
    );
    const dlgSrc = fs.readFileSync(dlgPath, 'utf8');
    expect(dlgSrc).toContain('Could not encrypt this message. Try again or send unencrypted?');
    expect(dlgSrc).toContain('Retry');
    expect(dlgSrc).toContain('Send unencrypted');
    expect(dlgSrc).toContain('Cancel');
  });
});
