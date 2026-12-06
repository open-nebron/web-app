'use client';

import * as React from 'react';
import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { EncryptionStatus } from '@/lib/chat-types';

export interface MessageLockBadgeProps {
  encrypted?: boolean;
  encryptionStatus?: EncryptionStatus;
  isSelf?: boolean;
  className?: string;
}

/**
 * Tiny 24px muted lock icon displayed on encrypted / partial message bubbles.
 * Historical plaintext messages render nothing.
 */
export function MessageLockBadge({
  encrypted,
  encryptionStatus,
  isSelf = false,
  className,
}: MessageLockBadgeProps) {
  const status: EncryptionStatus =
    encryptionStatus ?? (encrypted ? 'encrypted' : 'plaintext');

  if (status === 'plaintext' && !encrypted) {
    return null;
  }

  const tooltip =
    status === 'partial'
      ? 'Partially encrypted'
      : 'End-to-end encrypted';

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      data-testid="msg-lock-badge"
      data-encryption-status={status}
      className={cn(
        'inline-flex items-center justify-center w-6 h-6 shrink-0 select-none',
        isSelf ? 'text-primary-foreground/70' : 'text-muted-foreground/80',
        className
      )}
    >
      <Lock className="w-3 h-3" />
    </span>
  );
}
