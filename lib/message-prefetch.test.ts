import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chatApi } from './chat-api';
import { discardPrefetch, loadMessages, prefetchMessages } from './message-prefetch';

describe('message navigation', () => {
  const client = new QueryClient();
  const page = { data: [], hasMore: false };

  afterEach(() => {
    client.clear();
    vi.restoreAllMocks();
  });

  it('shares one in-flight request without inserting raw pages into the thread', async () => {
    const list = vi.spyOn(chatApi, 'listMessages').mockResolvedValue(page);
    prefetchMessages(client, 'abc');
    prefetchMessages(client, 'abc');
    expect(await loadMessages(client, 'abc')).toEqual(page);
    expect(list).toHaveBeenCalledTimes(1);
    expect(client.getQueryState(['messages', 'abc'])).toBeUndefined();

    // An explicit refresh should see newer messages.
    await loadMessages(client, 'abc');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('drops outdated speculative data if a socket event arrives before navigation', async () => {
    const list = vi.spyOn(chatApi, 'listMessages').mockResolvedValue(page);
    prefetchMessages(client, 'abc');
    discardPrefetch(client, 'abc');
    await loadMessages(client, 'abc');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('does not prefetch a previously opened conversation', () => {
    const list = vi.spyOn(chatApi, 'listMessages').mockResolvedValue(page);
    client.setQueryData(['messages', 'abc'], { pages: [page], pageParams: [undefined] });
    prefetchMessages(client, 'abc');
    expect(list).not.toHaveBeenCalled();
  });

  it('keeps pagination separate from a prefetched first page', async () => {
    const list = vi.spyOn(chatApi, 'listMessages').mockResolvedValue(page);
    prefetchMessages(client, 'abc');
    await loadMessages(client, 'abc', 'cursor');
    await loadMessages(client, 'abc');
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenLastCalledWith('abc', { before: 'cursor', limit: 30 });
  });
});
