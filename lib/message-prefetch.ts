import type { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/lib/auth-store';
import { chatApi } from '@/lib/chat-api';

// Keep speculative responses separate from the decrypted, paginated message cache.
function firstPage(conversationId: string) {
  return {
    queryKey: ['message-prefetch', useAuthStore.getState().user?.userId, conversationId],
    queryFn: () => chatApi.listMessages(conversationId, { limit: 30 }),
    retry: false,
    staleTime: 10_000,
    gcTime: 10_000,
  };
}

export function prefetchMessages(client: QueryClient, conversationId: string) {
  if (client.getQueryState(['messages', conversationId])) return;
  void client.prefetchQuery(firstPage(conversationId));
}

// A socket update may arrive between hovering a row and opening the thread.
// Leave a request alone once the mounted message query has taken ownership.
export function discardPrefetch(client: QueryClient, conversationId: string) {
  const { queryKey } = firstPage(conversationId);
  if (client.getQueryState(queryKey) && !client.getQueryState(['messages', conversationId])) {
    client.removeQueries({ queryKey, exact: true });
  }
}

export async function loadMessages(client: QueryClient, conversationId: string, before?: string) {
  if (before) return chatApi.listMessages(conversationId, { before, limit: 30 });
  const options = firstPage(conversationId);
  if (!client.getQueryState(options.queryKey)) return options.queryFn();

  try {
    return await client.fetchQuery(options);
  } finally {
    client.removeQueries({ queryKey: options.queryKey, exact: true });
  }
}
