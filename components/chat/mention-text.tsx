'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { UserPopover } from '@/components/users/user-popover';
import { useSpaceDetail, useMySpaces } from '@/hooks/useSpaces';
import { Hash, Volume2, Megaphone, MessagesSquare, Check, ChevronRight, Copy, FileText, Film, Layers, Radio, User } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import {
  parseChatBlocks,
  parseInlineChatSegments,
  replaceEmojiShortcodes,
} from '@/lib/chat-markdown';
import { parseNebronShareLink, type NebronShareLinkTarget } from '@/lib/share-utils';
import { cn } from '@/lib/utils';

function ChannelCard({ link }: { link: NebronShareLinkTarget }) {
  const { data: spaces } = useMySpaces();
  const space = spaces?.find(s => s.id === link.spaceId);
  const { data, isError } = useSpaceDetail(space?.id);
  const channel = !isError && space ? data?.channels.find(c => c.id === link.id) : undefined;
  const kind = channel?.kind;
  const Icon = kind === 'voice' ? Volume2 : kind === 'announcement' ? Megaphone : kind === 'forum' ? MessagesSquare : Hash;
  const type = kind === 'voice' ? 'Voice' : kind === 'announcement' ? 'Announcements' : kind === 'forum' ? 'Forum' : 'Text';
  return (
    <Link
      href={link.route}
      onClick={e => e.stopPropagation()}
      className="flex w-72 max-w-full items-center gap-3 rounded-xl border border-white/10 bg-neutral-950 px-3 py-3 text-left text-white transition-colors hover:bg-neutral-900"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{channel?.name ?? link.label}</span>
        <span className="block truncate text-xs text-neutral-400">
          {channel ? `${space?.name} · ${type}` : link.cta}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-neutral-400" />
    </Link>
  );
}

const MENTION_REGEX = /(?<![a-z0-9_])@([a-z0-9_]{3,20})(?![a-z0-9_-])/gi;
const CUSTOM_EMOJI_REGEX = /:([a-z0-9_]{2,32}):/g;

function highlightSearchText(text: string, query?: string, keyPrefix = 'hl'): React.ReactNode {
  if (!query || !query.trim() || !text) return text;
  const q = query.trim();
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(re);
  if (parts.length <= 1) return text;

  const lowerQ = q.toLowerCase();
  return parts.map((part, idx) =>
    part.toLowerCase() === lowerQ ? (
      <mark
        key={`${keyPrefix}-${idx}`}
        className="bg-amber-300/80 dark:bg-amber-500/40 text-foreground rounded px-0.5"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>
    )
  );
}

function renderTextWithCustomEmojisAndHighlight(
  segment: string,
  customEmojis?: Record<string, string>,
  searchQuery?: string,
  keyPrefix = 'seg'
): React.ReactNode {
  if (!segment) return segment;
  const customKeys = customEmojis ? new Set(Object.keys(customEmojis).map((k) => k.toLowerCase())) : undefined;
  const withShortcodes = replaceEmojiShortcodes(segment, customKeys);

  if (!customEmojis || Object.keys(customEmojis).length === 0) {
    return highlightSearchText(withShortcodes, searchQuery, keyPrefix);
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  CUSTOM_EMOJI_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CUSTOM_EMOJI_REGEX.exec(withShortcodes)) !== null) {
    const token = m[0];
    const name = (m[1] || '').toLowerCase();
    const url = customEmojis[name];
    if (m.index > cursor) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-t-${cursor}`}>
          {highlightSearchText(withShortcodes.slice(cursor, m.index), searchQuery, `${keyPrefix}-h-${cursor}`)}
        </React.Fragment>
      );
    }
    if (url) {
      nodes.push(
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${keyPrefix}-${m.index}-${name}`}
          src={url}
          alt={token}
          title={token}
          data-testid={`inline-custom-emoji-${name}`}
          className="inline-block w-5 h-5 align-text-bottom object-contain mx-0.5"
        />
      );
    } else {
      nodes.push(highlightSearchText(token, searchQuery, `${keyPrefix}-tok-${m.index}`));
    }
    cursor = m.index + token.length;
  }
  if (cursor < withShortcodes.length) {
    nodes.push(
      <React.Fragment key={`${keyPrefix}-tail`}>
        {highlightSearchText(withShortcodes.slice(cursor), searchQuery, `${keyPrefix}-htail`)}
      </React.Fragment>
    );
  }
  return nodes.length > 0 ? nodes : withShortcodes;
}

function CodeBlock({
  code,
  language,
  isSelf,
}: {
  code: string;
  language: string;
  isSelf: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({ variant: 'destructive', title: 'Could not copy code' });
    }
  };

  return (
    <div
      className={cn(
        'my-1.5 rounded-lg border overflow-hidden text-left',
        isSelf
          ? 'bg-primary-foreground/10 border-primary-foreground/25 text-primary-foreground'
          : 'bg-background/90 border-border/80 text-foreground'
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between px-2.5 py-1 text-[10px] font-mono border-b',
          isSelf ? 'border-primary-foreground/20 text-primary-foreground/80' : 'border-border/60 text-muted-foreground'
        )}
      >
        <span>{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 hover:opacity-80 transition-opacity"
          aria-label="Copy code block"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-2.5 font-mono text-xs overflow-x-auto leading-relaxed whitespace-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface ResolvedMentionInfo {
  exists: boolean;
  userId?: string;
  verified?: boolean;
}

const mentionCache = new Map<string, ResolvedMentionInfo>();

interface MentionTextProps {
  body: string;
  mentions?: string[];
  isSelf?: boolean;
  nicknameMap?: Record<string, string>;
  customEmojis?: Record<string, string>;
  searchQuery?: string;
}

export function MentionText({
  body,
  mentions,
  isSelf = false,
  nicknameMap,
  customEmojis,
  searchQuery,
}: MentionTextProps) {
  const [, setTick] = useState(0);

  const tokens = useMemo(() => {
    if (!body) return [];
    const found: string[] = [];
    MENTION_REGEX.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = MENTION_REGEX.exec(body)) !== null) {
      const token = (m[1] || '').toLowerCase();
      if (token && !/^\d+$/.test(token) && !found.includes(token)) {
        found.push(token);
      }
    }
    return found;
  }, [body]);

  const hasKnownMentions = Array.isArray(mentions) ? mentions.length > 0 : tokens.length > 0;

  useEffect(() => {
    if (!hasKnownMentions || tokens.length === 0) return;
    let cancelled = false;

    const missing = tokens.filter((t) => !mentionCache.has(t));
    if (missing.length === 0) return;

    Promise.all(
      missing.map(async (uname) => {
        try {
          const user = await apiFetch<{ userId?: string; verified?: boolean }>(
            `/api/core/users/by-username/${encodeURIComponent(uname)}`
          );
          mentionCache.set(uname, {
            exists: Boolean(user?.userId),
            userId: user?.userId,
            verified: Boolean(user?.verified),
          });
        } catch {
          mentionCache.set(uname, { exists: false });
        }
      })
    ).then(() => {
      if (!cancelled) setTick((n) => n + 1);
    });

    return () => {
      cancelled = true;
    };
  }, [hasKnownMentions, tokens]);

  const blocks = useMemo(() => parseChatBlocks(body), [body]);
  const detectedNebronLinks = useMemo(() => {
    if (!body) return [] as NebronShareLinkTarget[];
    const seen = new Set<string>();
    const out: NebronShareLinkTarget[] = [];
    for (const blk of blocks) {
      if (blk.type === 'codeblock') continue;
      for (const seg of parseInlineChatSegments(blk.text)) {
        if (seg.type !== 'url') continue;
        const parsed = parseNebronShareLink(seg.url);
        if (parsed && !seen.has(parsed.route) && out.length < 2) {
          seen.add(parsed.route);
          out.push(parsed);
        }
      }
    }
    return out;
  }, [body, blocks]);

  if (!body) return null;

  const renderInline = (text: string, prefix: string): React.ReactNode => {
    const segments = parseInlineChatSegments(text);
    return segments.map((seg, idx) => {
      const k = `${prefix}-${idx}`;
      switch (seg.type) {
        case 'code':
          return (
            <code
              key={k}
              className={cn(
                'px-1 py-0.5 rounded font-mono text-[0.85em]',
                isSelf ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-background/80 text-foreground border border-border/60'
              )}
            >
              {highlightSearchText(seg.text, searchQuery, `${k}-c`)}
            </code>
          );
        case 'bold':
          return (
            <strong key={k} className="font-semibold">
              {renderTextWithCustomEmojisAndHighlight(seg.text, customEmojis, searchQuery, `${k}-b`)}
            </strong>
          );
        case 'italic':
          return (
            <em key={k} className="italic">
              {renderTextWithCustomEmojisAndHighlight(seg.text, customEmojis, searchQuery, `${k}-i`)}
            </em>
          );
        case 'strike':
          return (
            <del key={k} className="line-through opacity-80">
              {renderTextWithCustomEmojisAndHighlight(seg.text, customEmojis, searchQuery, `${k}-s`)}
            </del>
          );
        case 'url': {
          const nebronLink = parseNebronShareLink(seg.url);
          if (nebronLink) {
            if (detectedNebronLinks.some(link => link.route === nebronLink.route)) return null;
            return (
              <Link
                key={k}
                href={nebronLink.route}
                onClick={(e) => e.stopPropagation()}
                className={cn(
                  'underline underline-offset-2 break-all hover:opacity-80',
                  isSelf ? 'text-primary-foreground font-medium' : 'text-primary font-medium'
                )}
              >
                {highlightSearchText(nebronLink.label, searchQuery, `${k}-u`)}
              </Link>
            );
          }
          return (
            <a
              key={k}
              href={seg.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={cn(
                'underline underline-offset-2 break-all hover:opacity-80',
                isSelf ? 'text-primary-foreground font-medium' : 'text-primary font-medium'
              )}
            >
              {highlightSearchText(seg.display, searchQuery, `${k}-u`)}
            </a>
          );
        }
        case 'mention': {
          const lower = seg.username.toLowerCase();
          const info = hasKnownMentions ? mentionCache.get(lower) : undefined;
          if (!/^\d+$/.test(lower) && info?.exists) {
            const displayLabel = (info.userId && nicknameMap?.[info.userId]) || seg.username;
            const chip = (
              <span
                className={cn(
                  'font-semibold underline decoration-dotted underline-offset-2 inline-flex items-center gap-0.5 cursor-pointer',
                  isSelf ? 'text-primary-foreground' : 'text-primary hover:opacity-80'
                )}
              >
                <span>@{displayLabel}</span>
                <VerifiedBadge verified={info.verified} size="sm" />
              </span>
            );
            if (info.userId) {
              return (
                <UserPopover key={k} userId={info.userId}>
                  <span onClick={(e) => e.stopPropagation()}>{chip}</span>
                </UserPopover>
              );
            }
            return (
              <Link key={k} href={`/${lower}`} onClick={(e) => e.stopPropagation()}>
                {chip}
              </Link>
            );
          }
          return (
            <React.Fragment key={k}>
              {highlightSearchText(seg.raw, searchQuery, `${k}-m`)}
            </React.Fragment>
          );
        }
        default:
          return (
            <React.Fragment key={k}>
              {renderTextWithCustomEmojisAndHighlight(seg.text, customEmojis, searchQuery, k)}
            </React.Fragment>
          );
      }
    });
  };

  return (
    <div className="space-y-1">
      {blocks.map((block, bIdx) => {
        if (block.type === 'codeblock') {
          return (
            <CodeBlock
              key={`cb-${bIdx}`}
              code={block.code}
              language={block.language}
              isSelf={isSelf}
            />
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote
              key={`qt-${bIdx}`}
              className={cn(
                'border-l-2 pl-2.5 py-0.5 my-0.5 italic text-xs leading-relaxed',
                isSelf
                  ? 'border-primary-foreground/60 text-primary-foreground/90'
                  : 'border-primary/60 text-muted-foreground'
              )}
            >
              {renderInline(block.text, `qt-${bIdx}`)}
            </blockquote>
          );
        }
        return (
          <div key={`p-${bIdx}`} className="whitespace-pre-wrap break-words">
            {renderInline(block.text, `p-${bIdx}`)}
          </div>
        );
      })}

      {detectedNebronLinks.map((link) => {
        if (link.kind === 'channel') return <ChannelCard key={link.route} link={link} />;
        const CardIcon =
          link.kind === 'reel'
            ? Film
            : link.kind === 'space_invite'
              ? Layers
              : link.kind === 'profile'
                ? User
                : link.kind === 'live'
                  ? Radio
                  : FileText;
        return (
          <Link
            key={link.route}
            href={link.route}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'mt-1.5 flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors',
              isSelf
                ? 'border-primary-foreground/25 bg-primary-foreground/10 hover:bg-primary-foreground/15 text-primary-foreground'
                : 'border-border bg-background/80 hover:bg-accent/60 text-foreground'
            )}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                isSelf ? 'bg-primary-foreground/15' : 'bg-primary/10 text-primary'
              )}
            >
              <CardIcon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold truncate">{link.label}</span>
              <span
                className={cn(
                  'block text-[11px] font-medium truncate',
                  isSelf ? 'text-primary-foreground/80' : 'text-primary'
                )}
              >
                {link.cta}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 opacity-60 shrink-0" />
          </Link>
        );
      })}
    </div>
  );
}
