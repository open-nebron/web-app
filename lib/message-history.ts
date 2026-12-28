import { replaceEqualDeep, type InfiniteData } from '@tanstack/react-query';
import type { ChatMessage } from './chat-types';

type Page = { data: ChatMessage[]; hasMore: boolean };
export type History = InfiniteData<Page>;

// Infinite queries assemble all pages before committing. Remember which rows
// existed when the request began, without persisting metadata to IndexedDB.
const requests = new WeakMap<Page, { start?: History; older: boolean }>();

export function fetchedPage<T extends Page>(page: T, start: History | undefined, older: boolean) {
  requests.set(page, { start, older });
  return page;
}

export function shareHistory(previous: unknown, incoming: unknown) {
  const current = previous as History | undefined;
  const next = incoming as History;
  const first = next.pages?.[0];
  const last = next.pages?.[next.pages.length - 1];
  const request = requests.get(first) ?? requests.get(last);
  if (!request) return replaceEqualDeep(previous, incoming);
  for (const page of next.pages) requests.delete(page);
  if (!current?.pages.length) return next;

  // Pagination captured the prefix before the network request. Use the live prefix.
  if (request.older) {
    return { ...next, pages: [...current.pages, last] };
  }
  const start = new Map(request.start?.pages[0]?.data.map(m => [m.id, m]));
  const live = new Map(current.pages[0].data.map(m => [m.id, m]));
  const ids = new Set<string>();
  const pages = next.pages.map(page => ({
    ...page,
    data: page.data.map(row => {
      ids.add(row.id);
      const cached = live.get(row.id);
      if (!cached || row.deleted) return row;
      if (cached.deleted || (start.has(row.id) && cached !== start.get(row.id) &&
          cached.editedAt !== start.get(row.id)?.editedAt)) return cached;
      return cached.status === 'read' ? { ...row, status: cached.status } : row;
    }),
  }));
  const added = current.pages[0].data.filter(m =>
    !ids.has(m.id) && (!start.has(m.id) || m.id.startsWith('temp-'))
  );
  pages[0].data = [...added, ...pages[0].data];
  return replaceEqualDeep(current, { ...next, pages });
}

export function confirmMessage(history: History | undefined, clientId: string,
  receipt: Pick<ChatMessage, 'id'> & Partial<Omit<ChatMessage, 'body'>> & { body?: string | null }, fallback?: ChatMessage) {
  if (!history?.pages.length) return history;
  const tempId = 'temp-' + clientId;
  const row = history.pages[0].data.find(m => m.id === tempId) ?? fallback;
  if (!row) return history;
  const pages = history.pages.map(page => ({
    ...page, data: page.data.filter(m => m.id !== tempId),
  }));
  const existing = pages.find(page => page.data.some(m => m.id === receipt.id));
  const sent: ChatMessage = {
    ...row, ...receipt, clientId, status: 'sent',
    body: receipt.body ?? row.body, createdAt: receipt.createdAt || row.createdAt,
  };
  if (existing) {
    existing.data = existing.data.map(m => m.id !== receipt.id ? m : {
      ...sent, ...m, clientId, status: m.status === 'read' ? 'read' : 'sent',
      body: m.deleted || m.editedAt || !sent.encrypted ? m.body : row.body,
    });
  } else {
    pages[0].data.unshift(sent);
  }
  return { ...history, pages };
}

export function markReadThrough(history: History | undefined, target: string, sender?: string) {
  if (!history || !sender) return history;
  let reached = false;
  const pages = history.pages.map(page => ({
    ...page,
    data: page.data.map(m => {
      if (m.id === target) reached = true;
      if (!reached || m.senderId !== sender || m.id.startsWith('temp-') || m.status === 'failed') return m;
      return { ...m, status: 'read' as const };
    }),
  }));
  return reached ? { ...history, pages } : history;
}
