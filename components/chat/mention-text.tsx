'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { UserPopover } from '@/components/users/user-popover';
import { cn } from '@/lib/utils';

const MENTION_REGEX = /(?<![a-z0-9_])@([a-z0-9_]{3,20})(?![a-z0-9_-])/gi;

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
}

export function MentionText({ body, mentions, isSelf = false, nicknameMap }: MentionTextProps) {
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

  if (!body) return null;
  if (!hasKnownMentions || tokens.length === 0) {
    return <>{body}</>;
  }

  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  MENTION_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = MENTION_REGEX.exec(body)) !== null) {
    const fullMatch = match[0];
    const rawToken = match[1] || '';
    const lower = rawToken.toLowerCase();

    if (match.index > lastIdx) {
      parts.push(body.slice(lastIdx, match.index));
    }

    const info = mentionCache.get(lower);
    if (!/^\d+$/.test(lower) && info?.exists) {
      const displayLabel = (info.userId && nicknameMap?.[info.userId]) || rawToken;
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
        parts.push(
          <UserPopover key={`${match.index}-${lower}`} userId={info.userId}>
            <span onClick={(e) => e.stopPropagation()}>{chip}</span>
          </UserPopover>
        );
      } else {
        parts.push(
          <Link
            key={`${match.index}-${lower}`}
            href={`/${lower}`}
            onClick={(e) => e.stopPropagation()}
          >
            {chip}
          </Link>
        );
      }
    } else {
      parts.push(fullMatch);
    }

    lastIdx = match.index + fullMatch.length;
  }

  if (lastIdx < body.length) {
    parts.push(body.slice(lastIdx));
  }

  return <>{parts}</>;
}
