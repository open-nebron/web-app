'use client';

import { useEffect, useMemo } from 'react';
import { readPersistedChatDraft, useChatStore } from '@/lib/chat-store';

// The composer owns live text. Only notify the store and write to localStorage
// after a pause, or when leaving the conversation or hiding the page.
export function useChatDraft(conversationId: string) {
  const draft = useMemo(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: string | undefined;

    function flush() {
      clearTimeout(timer);
      if (pending === undefined) return;
      useChatStore.getState().setDraft(conversationId, pending);
      pending = undefined;
    }

    return {
      flush,
      read() {
        return pending ?? useChatStore.getState().drafts[conversationId] ?? readPersistedChatDraft(conversationId);
      },
      update(text: string) {
        pending = text;
        clearTimeout(timer);
        timer = setTimeout(flush, 200);
      },
      clear() {
        clearTimeout(timer);
        pending = undefined;
        useChatStore.getState().clearDraft(conversationId);
      },
    };
  }, [conversationId]);

  useEffect(() => {
    window.addEventListener('pagehide', draft.flush);
    document.addEventListener('visibilitychange', draft.flush);
    return () => {
      window.removeEventListener('pagehide', draft.flush);
      document.removeEventListener('visibilitychange', draft.flush);
      draft.flush();
    };
  }, [draft]);

  return draft;
}
