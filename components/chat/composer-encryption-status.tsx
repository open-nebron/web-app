'use client';

import * as React from 'react';
import { AlertTriangle, Lock, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PeerKeySummary } from '@/lib/crypto/peer-keys';

function warningStorageKey(conversationId: string): string {
  return `nebron:e2e_warn_dismissed:${conversationId}`;
}

export interface ComposerEncryptionStatusProps {
  conversationId: string;
  conversationKind: 'direct' | 'group' | 'channel';
  peerName?: string | null;
  keySummary?: PeerKeySummary | null;
  isLoading?: boolean;
}

/**
 * Dismissible per-session warning shown above the composer when recipients lack E2E keys.
 */
export function ComposerEncryptionWarning({
  conversationId,
  conversationKind,
  peerName,
  keySummary,
  isLoading = false,
}: ComposerEncryptionStatusProps) {
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !conversationId) return;
    try {
      setDismissed(window.sessionStorage.getItem(warningStorageKey(conversationId)) === '1');
    } catch {
      setDismissed(false);
    }
  }, [conversationId]);

  if (isLoading || !keySummary || keySummary.mode === 'encrypted' || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== 'undefined' && conversationId) {
      try {
        window.sessionStorage.setItem(warningStorageKey(conversationId), '1');
      } catch {
        // Ignore sessionStorage restrictions
      }
    }
  };

  let warningText = '';
  if (conversationKind === 'direct') {
    const label = peerName?.trim() || 'This user';
    warningText = `⚠ ${label} hasn't updated the app yet. This message will not be encrypted.`;
  } else if (keySummary.mode === 'partial') {
    warningText = `⚠ Encrypting for ${keySummary.withKeys.length} of ${keySummary.total} members. Members without keys yet will read plaintext.`;
  } else {
    warningText =
      '⚠ Some members haven’t updated the app yet. Messages will not be encrypted until they open the app.';
  }

  return (
    <div
      role="status"
      data-testid="composer-encryption-warning"
      className="mx-3 mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
        <span className="truncate">{warningText}</span>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss encryption warning"
        data-testid="dismiss-composer-encryption-warning"
        className="rounded p-0.5 hover:bg-amber-500/20 shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/**
 * Inline lock + status pill displayed inside the message composer.
 */
export function ComposerEncryptionLock({
  conversationKind,
  keySummary,
  isLoading = false,
}: Omit<ComposerEncryptionStatusProps, 'conversationId' | 'peerName'>) {
  if (isLoading || !keySummary) {
    return (
      <span
        data-testid="composer-lock-icon"
        data-encryption-mode="encrypted"
        title="Checking encryption status..."
        className="inline-flex items-center gap-1 h-8 px-1.5 shrink-0 mb-0.5 text-[11px] text-muted-foreground"
      >
        <Lock className="w-3.5 h-3.5 text-muted-foreground/60" />
      </span>
    );
  }

  if (keySummary.mode === 'encrypted') {
    return (
      <span
        data-testid="composer-lock-icon"
        data-encryption-mode="encrypted"
        title="Encrypted"
        aria-label="Encrypted"
        className="inline-flex items-center gap-1 h-8 px-1.5 shrink-0 mb-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
      >
        <Lock className="w-3.5 h-3.5 text-emerald-500" />
        <span className="hidden sm:inline">Encrypted</span>
      </span>
    );
  }

  if (keySummary.mode === 'partial' && conversationKind !== 'direct') {
    const label = `Encrypting for ${keySummary.withKeys.length} of ${keySummary.total} members`;
    return (
      <span
        data-testid="composer-lock-icon"
        data-encryption-mode="partial"
        title={label}
        aria-label={label}
        className="inline-flex items-center gap-1 h-8 px-1.5 shrink-0 mb-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400"
      >
        <Lock className="w-3.5 h-3.5 text-amber-500" />
        <span className="hidden sm:inline max-w-[180px] truncate">{label}</span>
      </span>
    );
  }

  const label = "Not encrypted — some members haven't updated";
  return (
    <span
      data-testid="composer-lock-icon"
      data-encryption-mode="plaintext"
      title={label}
      aria-label={label}
      className="inline-flex items-center gap-1 h-8 px-1.5 shrink-0 mb-0.5 text-[11px] font-medium text-muted-foreground"
    >
      <Lock className="w-3.5 h-3.5 text-muted-foreground/70" />
      <span className="hidden md:inline max-w-[200px] truncate">{label}</span>
    </span>
  );
}
