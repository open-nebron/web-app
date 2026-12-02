import type { Conversation } from './chat-types';

export const EMOJI_SHORTCODES: Record<string, string> = {
  heart: '\u2764\uFE0F',
  red_heart: '\u2764\uFE0F',
  fire: '\uD83D\uDD25',
  thumbsup: '\uD83D\uDC4D',
  '+1': '\uD83D\uDC4D',
  thumbsdown: '\uD83D\uDC4E',
  '-1': '\uD83D\uDC4E',
  smile: '\uD83D\uDE04',
  grin: '\uD83D\uDE01',
  joy: '\uD83D\uDE02',
  laughing: '\uD83D\uDE06',
  wink: '\uD83D\uDE09',
  blush: '\uD83D\uDE0A',
  heart_eyes: '\uD83D\uDE0D',
  thinking: '\uD83E\uDD14',
  sob: '\uD83D\uDE2D',
  cry: '\uD83D\uDE22',
  angry: '\uD83D\uDE20',
  clap: '\uD83D\uDC4F',
  '100': '\uD83D\uDCAF',
  sparkles: '\u2728',
  tada: '\uD83C\uDF89',
  rocket: '\uD83D\uDE80',
  star: '\u2B50',
  check: '\u2705',
  white_check_mark: '\u2705',
  x: '\u274C',
  warning: '\u26A0\uFE0F',
  wave: '\uD83D\uDC4B',
  pray: '\uD83D\uDE4F',
  eyes: '\uD83D\uDC40',
  skull: '\uD83D\uDC80',
  sunglasses: '\uD83D\uDE0E',
  party: '\uD83E\uDD73',
  rocket_ship: '\uD83D\uDE80',
};

const SHORTCODE_REGEX = /:([a-z0-9_+-]{1,32}):/gi;
const URL_DETECT_REGEX = /https?:\/\/[^\s<>()]+/i;

export type ChatBlockNode =
  | { type: 'codeblock'; language: string; code: string }
  | { type: 'quote'; text: string }
  | { type: 'paragraph'; text: string };

export type ChatInlineNode =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'strike'; text: string }
  | { type: 'url'; url: string; display: string }
  | { type: 'mention'; username: string; raw: string };

/**
 * Replaces known text shortcodes like :heart: with native unicode emojis,
 * while preserving space custom emoji tokens present in customEmojiKeys.
 */
export function replaceEmojiShortcodes(
  input: string,
  customEmojiKeys?: Set<string>
): string {
  if (!input || !input.includes(':')) return input;
  return input.replace(SHORTCODE_REGEX, (full, name: string) => {
    const lower = name.toLowerCase();
    if (customEmojiKeys && customEmojiKeys.has(lower)) {
      return full;
    }
    return EMOJI_SHORTCODES[lower] || full;
  });
}

/**
 * Extracts the first HTTP/HTTPS URL from text with trailing sentence punctuation stripped.
 */
export function extractFirstUrl(text: string): string | null {
  if (!text) return null;
  const m = text.match(URL_DETECT_REGEX);
  if (!m || !m[0]) return null;
  return trimUrlTrailingPunctuation(m[0]);
}

function trimUrlTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,!?;:'")\]}>]+$/, '');
}

/**
 * Parses message text into fenced code blocks, block quotes, and paragraphs.
 */
export function parseChatBlocks(body: string): ChatBlockNode[] {
  if (!body) return [];

  const blocks: ChatBlockNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  const pushTextSection = (section: string) => {
    if (!section) return;
    const lines = section.split('\n');
    let textBuffer: string[] = [];

    const flushBuffer = () => {
      const joined = textBuffer.join('\n').replace(/^\n+|\n+$/g, '');
      if (joined) {
        blocks.push({ type: 'paragraph', text: joined });
      }
      textBuffer = [];
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*>\s?/.test(line)) {
        flushBuffer();
        const quoteLines: string[] = [line.replace(/^\s*>\s?/, '')];
        while (i + 1 < lines.length && /^\s*>\s?/.test(lines[i + 1])) {
          i++;
          quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        }
        blocks.push({ type: 'quote', text: quoteLines.join('\n') });
      } else {
        textBuffer.push(line);
      }
    }

    flushBuffer();
  };

  while ((match = fenceRegex.exec(body)) !== null) {
    if (match.index > cursor) {
      pushTextSection(body.slice(cursor, match.index));
    }
    const language = (match[1] || '').trim();
    const code = (match[2] || '').replace(/\n$/, '');
    blocks.push({ type: 'codeblock', language, code });
    cursor = match.index + match[0].length;
  }

  if (cursor < body.length) {
    pushTextSection(body.slice(cursor));
  }

  return blocks;
}

/**
 * Parses a single text block into inline code, bold, italic, strike, URLs, and @mentions.
 * Leaves #hashtags untouched as plain text per DM behavior spec.
 */
export function parseInlineChatSegments(input: string): ChatInlineNode[] {
  if (!input) return [];

  const tokenRegex =
    /(`[^`\n]+`|\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|\*[^*\n]+?\*|https?:\/\/[^\s<>()]+|(?<![a-z0-9_])@[a-z0-9_]{3,20}(?![a-z0-9_-]))/gi;

  const nodes: ChatInlineNode[] = [];
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = tokenRegex.exec(input)) !== null) {
    if (m.index > cursor) {
      nodes.push({ type: 'text', text: input.slice(cursor, m.index) });
    }

    const token = m[0];
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push({ type: 'code', text: token.slice(1, -1) });
      cursor = m.index + token.length;
    } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      nodes.push({ type: 'bold', text: token.slice(2, -2) });
      cursor = m.index + token.length;
    } else if (token.startsWith('~~') && token.endsWith('~~') && token.length > 4) {
      nodes.push({ type: 'strike', text: token.slice(2, -2) });
      cursor = m.index + token.length;
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      nodes.push({ type: 'italic', text: token.slice(1, -1) });
      cursor = m.index + token.length;
    } else if (/^https?:\/\//i.test(token)) {
      const cleanUrl = trimUrlTrailingPunctuation(token);
      nodes.push({ type: 'url', url: cleanUrl, display: cleanUrl });
      cursor = m.index + cleanUrl.length;
      tokenRegex.lastIndex = cursor;
    } else if (token.startsWith('@')) {
      nodes.push({
        type: 'mention',
        username: token.slice(1),
        raw: token,
      });
      cursor = m.index + token.length;
    } else {
      nodes.push({ type: 'text', text: token });
      cursor = m.index + token.length;
    }
  }

  if (cursor < input.length) {
    nodes.push({ type: 'text', text: input.slice(cursor) });
  }

  return nodes;
}

/**
 * Strips chat markdown syntax cleanly for single-line conversation list previews.
 */
export function stripChatMarkdown(text: string): string {
  if (!text) return '';
  let out = text
    .replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
    .replace(/~~([^~\n]+?)~~/g, '$1')
    .replace(/\*([^*\n]+?)\*/g, '$1')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  out = replaceEmojiShortcodes(out);
  return out;
}

function getConversationTimestampMs(conv: Conversation): number {
  const ts = conv.lastMessage?.createdAt || conv.lastMessageAt || conv.createdAt;
  if (!ts) return 0;
  const ms = new Date(ts).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Sorts conversations by: unread first, then pinned, then most recent activity descending.
 */
export function sortConversations(
  conversations: Conversation[],
  pinnedIds: string[],
  locallyUnreadIds: string[] = []
): Conversation[] {
  const pinnedSet = new Set(pinnedIds);
  const localUnreadSet = new Set(locallyUnreadIds);

  return [...conversations].sort((a, b) => {
    const aUnread = (a.unreadCount ?? 0) > 0 || localUnreadSet.has(a.id);
    const bUnread = (b.unreadCount ?? 0) > 0 || localUnreadSet.has(b.id);
    if (aUnread !== bUnread) return aUnread ? -1 : 1;

    const aPinned = pinnedSet.has(a.id);
    const bPinned = pinnedSet.has(b.id);
    if (aPinned !== bPinned) return aPinned ? -1 : 1;

    return getConversationTimestampMs(b) - getConversationTimestampMs(a);
  });
}
