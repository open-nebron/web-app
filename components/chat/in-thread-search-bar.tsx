'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import type { ChatMessage } from '@/lib/chat-types';

interface InThreadSearchBarProps {
  open: boolean;
  messages: ChatMessage[];
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
}

export function InThreadSearchBar({
  open,
  messages,
  query,
  onQueryChange,
  onClose,
}: InThreadSearchBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const [matchIndex, setMatchIndex] = useState(0);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
  }, [open]);

  // Collect matching message IDs sorted newest -> oldest so index 0 is latest match
  const matchedIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const ids: string[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (!m.deleted && m.id && m.body && m.body.toLowerCase().includes(q)) {
        ids.push(m.id);
      }
    }
    return ids;
  }, [messages, query]);

  useEffect(() => {
    setMatchIndex(0);
  }, [query]);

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
                placeholder="Find in conversation..."
                className="h-8 pl-8 pr-2 text-xs bg-background"
                aria-label="Search in conversation"
              />
            </div>

            {query.trim().length > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums shrink-0 min-w-14 text-center">
                {matchedIds.length > 0
                  ? `${matchIndex + 1} of ${matchedIds.length}`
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
        </motion.div>
      )}
    </AnimatePresence>
  );
}
