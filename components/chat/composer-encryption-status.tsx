'use client';

import * as React from 'react';
import { AlertTriangle, Lock, X } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
 * Subtle lock icon with hover/focus tooltip displayed inside the message composer.
 */
export function ComposerEncryptionLock({
  conversationKind,
  keySummary,
  isLoading = false,
}: Omit<ComposerEncryptionStatusProps, 'conversationId' | 'peerName'>) {
  let mode: 'encrypted' | 'partial' | 'plaintext' = 'encrypted';
  let label = 'Checking encryption status...';
  let iconClass = 'text-muted-foreground/60';

  if (!isLoading && keySummary) {
    if (keySummary.mode === 'encrypted') {
      mode = 'encrypted';
      label = 'End-to-end encrypted';
      iconClass = 'text-emerald-500';
    } else if (keySummary.mode === 'partial' && conversationKind !== 'direct') {
      mode = 'partial';
      label = `Encrypting for ${keySummary.withKeys.length} of ${keySummary.total} members`;
      iconClass = 'text-amber-500';
    } else {
      mode = 'plaintext';
      label = "Not encrypted — some members haven't updated";
      iconClass = 'text-muted-foreground/70';
    }
  }

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="composer-lock-icon"
            data-encryption-mode={mode}
            title={label}
            aria-label={label}
            className={cn(
              'inline-flex items-center justify-center h-8 w-8 rounded-full shrink-0 mb-0.5 transition-colors hover:bg-muted/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
            )}
          >
            <Lock className={cn('w-3.5 h-3.5', iconClass)} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
