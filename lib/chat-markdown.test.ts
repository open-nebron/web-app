import { describe, it, expect } from 'vitest';
import {
  parseChatBlocks,
  parseInlineChatSegments,
  replaceEmojiShortcodes,
  extractFirstUrl,
  stripChatMarkdown,
  sortConversations,
} from './chat-markdown';
import type { Conversation } from './chat-types';

function makeConv(
  id: string,
  overrides: Partial<Conversation> = {}
): Conversation {
  return {
    id,
    kind: 'direct',
    name: undefined,
    createdAt: '2026-12-01T00:00:00Z',
    lastMessage: null,
    lastMessageAt: '2026-12-01T00:00:00Z',
    unreadCount: 0,
    ...overrides,
  };
}

describe('chat-markdown', () => {
  it('replaces known emoji shortcodes while preserving custom emoji keys', () => {
    const out = replaceEmojiShortcodes('Hello :heart: and :fire: plus :custom_wave:');
    expect(out).toBe('Hello \u2764\uFE0F and \uD83D\uDD25 plus :custom_wave:');

    const overridden = replaceEmojiShortcodes('Hi :fire:', new Set(['fire']));
    expect(overridden).toBe('Hi :fire:');
  });

  it('parses fenced code blocks and block quotes separately from paragraphs', () => {
    const input = '> First quote line\n> Second quote line\n\nNormal text\n```ts\nconst x = 1;\n```';
    const blocks = parseChatBlocks(input);
    expect(blocks).toEqual([
      { type: 'quote', text: 'First quote line\nSecond quote line' },
      { type: 'paragraph', text: 'Normal text' },
      { type: 'codeblock', language: 'ts', code: 'const x = 1;' },
    ]);
  });

  it('parses bold, italic, strike, inline code, URLs, and @mentions while keeping #hashtags plain', () => {
    const segs = parseInlineChatSegments(
      'Check **bold**, *ital*, ~~old~~, `cmd`, https://nebron.local/chat?a=1. Hey @alice #general'
    );

    expect(segs.some((s) => s.type === 'bold' && s.text === 'bold')).toBe(true);
    expect(segs.some((s) => s.type === 'italic' && s.text === 'ital')).toBe(true);
    expect(segs.some((s) => s.type === 'strike' && s.text === 'old')).toBe(true);
    expect(segs.some((s) => s.type === 'code' && s.text === 'cmd')).toBe(true);
    expect(segs.some((s) => s.type === 'url' && s.url === 'https://nebron.local/chat?a=1')).toBe(true);
    expect(segs.some((s) => s.type === 'mention' && s.username === 'alice')).toBe(true);
    // Hashtags stay inside plain text segment
    expect(segs.some((s) => s.type === 'text' && s.text.includes('#general'))).toBe(true);
  });

  it('extracts first URL without trailing punctuation', () => {
    expect(extractFirstUrl('Look at https://example.com/path/123.')).toBe(
      'https://example.com/path/123'
    );
    expect(extractFirstUrl('No URLs here')).toBeNull();
  });

  it('strips markdown syntax cleanly for conversation list previews', () => {
    const stripped = stripChatMarkdown('> **Hey** *team*, check `deploy` :rocket:');
    expect(stripped).toBe('Hey team, check deploy \uD83D\uDE80');
  });

  it('sorts conversations by unread first, then pinned, then recency descending', () => {
    const olderUnread = makeConv('c-unread', {
      unreadCount: 2,
      lastMessageAt: '2026-12-01T10:00:00Z',
    });
    const middlePinned = makeConv('c-pinned', {
      unreadCount: 0,
      lastMessageAt: '2026-12-01T12:00:00Z',
    });
    const newestRegular = makeConv('c-newest', {
      unreadCount: 0,
      lastMessageAt: '2026-12-02T15:00:00Z',
    });
    const locallyUnread = makeConv('c-local-unread', {
      unreadCount: 0,
      lastMessageAt: '2026-12-01T08:00:00Z',
    });

    const sorted = sortConversations(
      [newestRegular, middlePinned, olderUnread, locallyUnread],
      ['c-pinned'],
      ['c-local-unread']
    );

    expect(sorted.map((c) => c.id)).toEqual([
      'c-unread',
      'c-local-unread',
      'c-pinned',
      'c-newest',
    ]);
  });
});
