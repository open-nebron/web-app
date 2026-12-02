import Papa from 'papaparse';
import { apiFetch } from './api';
import { normalizeStorageUrl } from './utils';

export const CONTACTS_LAST_SYNC_STORAGE_KEY = 'nebron:contacts_last_synced';
export const MAX_CONTACTS_COUNT = 5000;
export const MAX_CONTACT_CSV_BYTES = 5 * 1024 * 1024; // 5 MB

export interface CsvPreviewRow {
  name: string;
  email: string;
  phone: string;
}

export interface CsvPreviewSummary {
  previewRows: CsvPreviewRow[];
  totalRows: number;
}

export interface MatchedContactFriend {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
  isFollowing: boolean;
}

export interface ContactsUploadResponse {
  totalParsed: number;
  matched: MatchedContactFriend[];
  unmatchedEmails: string[];
  uploadedAt: string;
}

export interface ContactInviteRecord {
  id: string;
  email: string;
  status: 'pending' | 'accepted' | 'expired';
  inviteCode: string;
  acceptedByUserId: string | null;
  acceptedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface LatestContactsSync {
  lastUploadedAt: string | null;
  contactCount: number;
  matchedCount: number;
}

function pickCol(row: Record<string, unknown>, candidates: string[]): string {
  for (const c of candidates) {
    const val = row[c];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

export function parseContactsCsvPreview(csvText: string): CsvPreviewSummary {
  if (!csvText.trim()) {
    throw new Error('Please choose a CSV file or paste CSV text.');
  }

  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  const fields = parsed.meta.fields || [];
  const emailCols = ['email', 'e-mail', 'email address', 'e-mail 1 - value', 'mail'];
  const phoneCols = ['phone', 'phone number', 'mobile', 'phone 1 - value', 'telephone'];
  const nameCols = ['name', 'full name', 'given name', 'first name'];

  const hasKnownColumn = fields.some(
    (f) => emailCols.includes(f) || phoneCols.includes(f) || nameCols.includes(f)
  );
  if (!hasKnownColumn) {
    throw new Error('CSV must include columns like name, email, or phone.');
  }

  if (parsed.data.length > MAX_CONTACTS_COUNT) {
    throw new Error(`CSV exceeds the ${MAX_CONTACTS_COUNT} contact limit.`);
  }

  const previewRows: CsvPreviewRow[] = parsed.data.slice(0, 5).map((row) => ({
    name:
      pickCol(row, nameCols) ||
      [row['first name'], row['last name']]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .join(' '),
    email: pickCol(row, emailCols),
    phone: pickCol(row, phoneCols),
  }));

  return {
    previewRows,
    totalRows: parsed.data.length,
  };
}

export function getSavedContactsLastSync(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(CONTACTS_LAST_SYNC_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveContactsLastSync(iso: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONTACTS_LAST_SYNC_STORAGE_KEY, iso);
  } catch {
    // Ignore storage error
  }
}

export const contactsApi = {
  async uploadCsvFile(file: File): Promise<ContactsUploadResponse> {
    if (file.size > MAX_CONTACT_CSV_BYTES) {
      throw new Error('CSV file must be 5 MB or smaller.');
    }
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiFetch<ContactsUploadResponse>('/api/core/contacts/upload', {
      method: 'POST',
      body: formData,
    });
    saveContactsLastSync(res.uploadedAt);
    return {
      ...res,
      matched: (res.matched || []).map((m) => ({
        ...m,
        avatarUrl: m.avatarUrl ? normalizeStorageUrl(m.avatarUrl) : null,
      })),
    };
  },

  async uploadCsvText(csvText: string): Promise<ContactsUploadResponse> {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const file = new File([blob], 'contacts.csv', { type: 'text/csv' });
    return this.uploadCsvFile(file);
  },

  async getLatestSync(): Promise<LatestContactsSync> {
    return apiFetch<LatestContactsSync>('/api/core/contacts/uploads/latest');
  },

  async sendInvites(emails: string[]): Promise<{
    sent: number;
    failed: string[];
    invites: ContactInviteRecord[];
  }> {
    return apiFetch('/api/core/contacts/invite', {
      method: 'POST',
      body: JSON.stringify({ emails }),
    });
  },

  async listInvites(): Promise<ContactInviteRecord[]> {
    const res = await apiFetch<{ invites: ContactInviteRecord[] }>('/api/core/contacts/invites');
    return res.invites || [];
  },

  async acceptInvite(code: string): Promise<void> {
    await apiFetch<void>(`/api/core/invites/accept/${encodeURIComponent(code)}`, {
      method: 'POST',
    });
  },
};
