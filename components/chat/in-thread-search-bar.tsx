'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronUp, Lock, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useCrypto } from '@/hooks/use-crypto';
import type { LocalMessagePlaintext } from '@/lib/crypto/local-store';
import type { ChatMessage } from '@/lib/chat-types';

interface InThreadSearchBarProps {
  open: boolean;
  conversationId?: string;
  isEncrypted?: boolean;
  messages: ChatMessage[];
  members?: Array<{
    userId: string;
    name?: string | null;
    nickname?: string | null;
    username?: string | null;
  }>;
  hasOlder: boolean;
  loadingOlder: boolean;
  loadOlder: () => Promise<{ isError: boolean }>;
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
}

export function InThreadSearchBar({
  open,
  conversationId,
  isEncrypted = false,
  messages,
  members,
  hasOlder,
  loadingOlder,
  loadOlder,
  query,
  onQueryChange,
  onClose,
}: InThreadSearchBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const { client: cryptoClient } = useCrypto();
  const inputRef = useRef<HTMLInputElement>(null);
  const [sender, setSender] = useState('');
  const [date, setDate] = useState('');
  const [kind, setKind] = useState('');
  const filtered = !!(sender || date || kind);
  useEffect(() => {
    setSender('');
    setDate('');
    setKind('');
  }, [conversationId, open]);
  const [matchIndex, setMatchIndex] = useState(0);
  const [localCacheMatches, setLocalCacheMatches] = useState<LocalMessagePlaintext[]>([]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open]);

  // Decrypt on demand inside worker over local IndexedDB message cache as user types
  useEffect(() => {
    const q = query.trim();
    if (!open || !conversationId || !q || !cryptoClient) {
      setLocalCacheMatches([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void cryptoClient
        .searchLocalMessages({ conversationId, query: q })
        .then((res) => {
          if (!cancelled) {
            setLocalCacheMatches(res);
          }
        })
        .catch(() => {
          if (!cancelled) setLocalCacheMatches([]);
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, conversationId, query, cryptoClient]);

  // Collect matching message IDs sorted newest -> oldest so index 0 is latest match
  const { matchedIds, offlineOnlyMatches } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q && !filtered)
      return { matchedIds: [] as string[], offlineOnlyMatches: [] as LocalMessagePlaintext[] };
    const inMemoryIds = new Set<string>();
    const ids: string[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (sender && sender !== m.senderId) continue;
      if (date && new Date(m.createdAt).toDateString() !== new Date(date + 'T00:00').toDateString())
        continue;
      if (kind === 'file' && !m.fileKey) continue;
      if (kind === 'link' && !/https?:\/\//i.test(m.body || '')) continue;
      if (!m.deleted && m.id && (!q || m.body?.toLowerCase().includes(q))) {
        inMemoryIds.add(m.id);
        ids.push(m.id);
      }
    }
    const extraCached: LocalMessagePlaintext[] = [];
    for (let i = localCacheMatches.length - 1; i >= 0; i--) {
      const cached = localCacheMatches[i];
      if (!filtered && cached?.id && !inMemoryIds.has(cached.id)) {
        extraCached.push(cached);
      }
    }
    return { matchedIds: ids, offlineOnlyMatches: extraCached };
  }, [messages, localCacheMatches, query, filtered, sender, date, kind]);

  useEffect(() => {
    setMatchIndex(0);
  }, [query, sender, date, kind]);

  const senders = useMemo(() => {
    if (!open) return [];
    const names = new Map(
      messages.map((m) => [
        m.senderId,
        m.senderProfile?.name || m.senderProfile?.username || m.senderId,
      ]),
    );
    for (const m of members ?? [])
      names.set(m.userId, m.nickname || m.name || m.username || names.get(m.userId) || m.userId);
    return Array.from(names.entries());
  }, [members, messages, open]);

  const remaining = useRef(0);
  const oldest = messages[0]?.createdAt;
  const pastDate = Boolean(date && oldest && new Date(oldest) < new Date(date + 'T00:00'));
  const [scan, setScan] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setScan(null);
    setFailed(false);
  }, [open, conversationId, query, sender, date, kind]);
  // Use the normal history pipeline so encrypted text never leaves the device.
  useEffect(() => {
    if (!open || scan === null || loadingOlder) return;
    if (matchedIds.length > scan || !hasOlder || pastDate || remaining.current <= 0) {
      if (matchedIds.length > scan) setMatchIndex(scan);
      setScan(null);
      return;
    }
    const timer = setTimeout(() => {
      remaining.current--;
      void loadOlder().then((result) => {
        if (result.isError) {
          setScan(null);
          setFailed(true);
        }
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [open, scan, hasOlder, pastDate, loadingOlder, loadOlder, matchedIds.length, messages.length]);

  const scrollToMatch = (idx: number) => {
    const id = matchedIds[idx];
    if (!id) return;
    const el = document.getElementById(`message-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-amber-400', 'bg-amber-400/20');
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-amber-400', 'bg-amber-400/20');
      }, 1200);
    }
  };

  useEffect(() => {
    if (open && matchedIds.length > 0 && matchedIds[matchIndex]) {
      scrollToMatch(matchIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, matchIndex, matchedIds.length]);

  const handleNextOlder = () => {
    if (matchedIds.length === 0) return;
    setMatchIndex((prev) => (prev + 1) % matchedIds.length);
  };

  const handlePrevNewer = () => {
    if (matchedIds.length === 0) return;
    setMatchIndex((prev) => (prev - 1 + matchedIds.length) % matchedIds.length);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { height: 0, opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="border-b bg-muted/40 overflow-hidden shrink-0"
          data-testid="in-thread-search-bar"
        >
          <div className="flex flex-wrap gap-2 px-4 pt-2 text-xs [&>*]:rounded-lg [&>*]:border [&>*]:bg-background [&>*]:p-1">
            <select
              aria-label="Sender"
              className="max-w-40"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
            >
              <option value="">Everyone</option>
              {senders.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Sent on"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <select aria-label="Content type" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Everything</option>
              <option value="file">Attachments</option>
              <option value="link">Links</option>
            </select>
            {hasOlder && !pastDate && (
              <button
                type="button"
                onClick={() => {
                  setFailed(false);
                  remaining.current = filtered || query.trim() ? 20 : 1;
                  setScan(scan === null ? matchedIds.length : null);
                }}
              >
                {scan !== null
                  ? 'Stop search'
                  : failed
                    ? 'Retry older messages'
                    : 'Search older messages'}
              </button>
            )}
          </div>
          <div className="px-4 py-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                ref={inputRef}
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    onClose();
                  } else if (e.key === 'Enter' && e.shiftKey) {
                    e.preventDefault();
                    handlePrevNewer();
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    handleNextOlder();
                  }
                }}
                placeholder={
                  isEncrypted ? 'Search this conversation (local only)' : 'Find in conversation...'
                }
                className="h-8 pl-8 pr-2 text-xs bg-background"
                aria-label="Search this conversation"
              />
            </div>

            {isEncrypted && (
              <span
                className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-medium shrink-0"
                title="Encrypted messages are searched locally on this device only"
              >
                <Lock className="w-2.5 h-2.5" />
                Local only
              </span>
            )}

            {(filtered || query.trim().length > 0) && (
              <span className="text-xs text-muted-foreground tabular-nums shrink-0 min-w-16 text-center">
                {matchedIds.length + offlineOnlyMatches.length > 0
                  ? matchedIds.length > 0
                    ? `${matchIndex + 1} of ${matchedIds.length}`
                    : `${offlineOnlyMatches.length} cached`
                  : '0 matches'}
              </span>
            )}

            <div className="flex items-center gap-0.5 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={matchedIds.length === 0}
                onClick={handleNextOlder}
                aria-label="Previous match"
                title="Previous (older) match"
              >
                <ChevronUp className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={matchedIds.length === 0}
                onClick={handlePrevNewer}
                aria-label="Next match"
                title="Next (newer) match"
              >
                <ChevronDown className="w-4 h-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={onClose}
                aria-label="Close thread search"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
          {offlineOnlyMatches.length > 0 && (
            <div className="px-4 pb-2 max-h-32 overflow-y-auto space-y-1 border-t border-border/50 pt-1.5">
              <p className="text-[10px] font-medium text-muted-foreground">
                Matched in encrypted local cache ({offlineOnlyMatches.length})
              </p>
              {offlineOnlyMatches.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="text-xs px-2 py-1 rounded bg-background/80 border border-border/50 truncate"
                >
                  {item.body}
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
