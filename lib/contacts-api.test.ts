import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  CONTACTS_LAST_SYNC_STORAGE_KEY,
  contactsApi,
  getSavedContactsLastSync,
  parseContactsCsvPreview,
} from './contacts-api';
import * as apiModule from './api';

describe('V6-4 Contacts sync & invite API helpers', () => {
  const storageMap = new Map<string, string>();

  beforeEach(() => {
    vi.restoreAllMocks();
    storageMap.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses first 5 CSV rows and supports Google Contacts headers', () => {
    const csv = [
      'First Name,Last Name,E-mail 1 - Value,Phone 1 - Value',
      'Alice,Smith,alice@example.com,+15551112222',
      'Bob,Jones,bob@example.com,+15553334444',
      'Carol,Lee,carol@example.com,',
      'Dan,Brown,dan@example.com,',
      'Eve,Kim,eve@example.com,',
      'Frank,Ray,frank@example.com,',
    ].join('\n');

    const res = parseContactsCsvPreview(csv);
    expect(res.totalRows).toBe(6);
    expect(res.previewRows).toHaveLength(5);
    expect(res.previewRows[0]).toEqual({
      name: 'Alice',
      email: 'alice@example.com',
      phone: '+15551112222',
    });

    expect(() => parseContactsCsvPreview('foo,bar\n1,2')).toThrow();
  });

  it('calls /contacts/upload, /contacts/invite, /contacts/invites, and /invites/accept/:code', async () => {
    const fetchSpy = vi
      .spyOn(apiModule, 'apiFetch')
      .mockResolvedValueOnce({
        totalParsed: 1,
        matched: [],
        unmatchedEmails: ['x@example.com'],
        uploadedAt: '2026-12-02T15:00:00.000Z',
      })
      .mockResolvedValueOnce({ sent: 1, failed: [], invites: [] })
      .mockResolvedValueOnce({ invites: [] })
      .mockResolvedValueOnce(undefined);

    const file = new File(['name,email\nX,x@example.com'], 'contacts.csv', { type: 'text/csv' });
    const upRes = await contactsApi.uploadCsvFile(file);
    expect(upRes.unmatchedEmails).toEqual(['x@example.com']);
    expect(getSavedContactsLastSync()).toBe('2026-12-02T15:00:00.000Z');
    expect(storageMap.get(CONTACTS_LAST_SYNC_STORAGE_KEY)).toBe('2026-12-02T15:00:00.000Z');

    await contactsApi.sendInvites(['x@example.com']);
    expect(fetchSpy).toHaveBeenNthCalledWith(2, '/api/core/contacts/invite', {
      method: 'POST',
      body: JSON.stringify({ emails: ['x@example.com'] }),
    });

    await contactsApi.listInvites();
    expect(fetchSpy).toHaveBeenNthCalledWith(3, '/api/core/contacts/invites');

    await contactsApi.acceptInvite('AbCdEfGh12345678');
    expect(fetchSpy).toHaveBeenNthCalledWith(4, '/api/core/invites/accept/AbCdEfGh12345678', {
      method: 'POST',
    });
  });
});
