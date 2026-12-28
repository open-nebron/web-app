import { describe, expect, it } from 'vitest';
import type { ChatMessage } from './chat-types';
import { confirmMessage, fetchedPage, markReadThrough, shareHistory, type History } from './message-history';

const message = (id: string) => ({ id, senderId: 'me', body: id } as ChatMessage);
const page = (...ids: string[]) => ({ data: ids.map(message), hasMore: true });
const history = (...ids: string[]): History => ({ pages: [page(...ids)], pageParams: [undefined] });
const ids = (data: History) => data.pages.flatMap(p => p.data.map(m => m.id));

describe('history and live delivery', () => {
  it('keeps live and pending rows but drops stale history during a refresh', () => {
    const start = history('temp-a', 'removed', 'old');
    const result = fetchedPage(page('also-live', 'old'), start, false);
    const current = history('live', 'also-live', 'temp-a', 'removed', 'old');
    expect(ids(shareHistory(current, { pages: [result] }) as History))
      .toEqual(['live', 'temp-a', 'also-live', 'old']);
  });

  it('keeps a confirmation arriving during the first fetch', () => {
    const result = fetchedPage(page('old'), undefined, false);
    const current = confirmMessage(history('temp-a'), 'a', { id: 'sent' });
    expect(ids(shareHistory(current, { pages: [result] }) as History)).toEqual(['sent', 'old']);
  });

  it('preserves the live prefix when loading older messages', () => {
    const start = history('temp-a', 'old');
    const older = fetchedPage(page('older'), start, true);
    const result = shareHistory(history('new', 'sent', 'old'), { pages: [...start.pages, older] });
    expect(ids(result as History)).toEqual(['new', 'sent', 'old', 'older']);
  });

  it('collapses HTTP echo and pending send and preserves read state', () => {
    const current = history('confirmed', 'temp-a');
    current.pages[0].data[0].status = 'read';
    const result = confirmMessage(current, 'a', { id: 'confirmed' })!;
    expect(ids(result)).toEqual(['confirmed']);
    expect(result.pages[0].data[0].status).toBe('read');
  });

  it('restores a lost optimistic row without losing encrypted plaintext', () => {
    const result = confirmMessage(history('old'), 'a', { id: 'sent', encrypted: true, body: null }, message('temp-a'));
    expect(result?.pages[0].data[0]).toMatchObject({ id: 'sent', body: 'temp-a', status: 'sent' });
  });

  it('never marks newer, failed, or unconfirmed messages read', () => {
    const current = history('newer', 'target', 'temp-a', 'failed', 'older');
    current.pages[0].data[3].status = 'failed';
    expect(markReadThrough(current, 'unknown', 'me')).toBe(current);
    expect(markReadThrough(current, 'target', 'me')?.pages[0].data.map(m => m.status))
      .toEqual([undefined, 'read', undefined, 'failed', 'read']);
  });
});
