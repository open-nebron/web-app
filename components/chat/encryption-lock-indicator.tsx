'use client';

import * as React from 'react';
import { Lock, ShieldCheck, Info } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ChatMessage } from '@/lib/chat-types';
import type { PeerKeySummary } from '@/lib/crypto/peer-keys';
import {
  computeConversationEncryptionSummary,
  type HeaderLockState,
} from '@/lib/crypto/encryption-summary';

export { computeConversationEncryptionSummary, type HeaderLockState };

export interface EncryptionLockIndicatorProps {
  messages: ChatMessage[];
  peerKeySummary?: PeerKeySummary | null;
  onOpenSafetyDetails?: () => void;
  className?: string;
}

export function EncryptionLockIndicator({
  messages,
  peerKeySummary,
  onOpenSafetyDetails,
  className,
}: EncryptionLockIndicatorProps) {
  const [open, setOpen] = React.useState(false);
  const [showMoreInfo, setShowMoreInfo] = React.useState(false);

  const summary = React.useMemo(
    () => computeConversationEncryptionSummary(messages, peerKeySummary),
    [messages, peerKeySummary]
  );

  const label =
    summary.state === 'encrypted'
      ? 'End-to-end encrypted'
      : summary.state === 'partial'
        ? 'Partially encrypted'
        : 'Not encrypted';

  const colorClasses =
    summary.state === 'encrypted'
      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/20'
      : summary.state === 'partial'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
        : 'bg-muted text-muted-foreground border-border hover:bg-muted/80';

  const iconColor =
    summary.state === 'encrypted'
      ? 'text-emerald-500'
      : summary.state === 'partial'
        ? 'text-amber-500'
        : 'text-muted-foreground';

  const unencryptedTotal = summary.unencryptedCount + summary.partialCount;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        data-testid="header-encryption-lock"
        data-encryption-state={summary.state}
        aria-label={label}
        title={label}
        className={cn(
          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors focus:outline-none',
          colorClasses,
          className
        )}
      >
        <Lock className={cn('w-2.5 h-2.5 shrink-0', iconColor)} />
        <span>{label}</span>
      </button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setShowMoreInfo(false);
        }}
      >
        <DialogContent className="sm:max-w-md" data-testid="encryption-status-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Lock className={cn('w-4 h-4', iconColor)} />
              Encryption status
            </DialogTitle>
            <DialogDescription>
              {summary.totalRecent > 0 ? (
                <>
                  Last {summary.totalRecent} message
                  {summary.totalRecent === 1 ? '' : 's'}:{' '}
                  {summary.encryptedCount} encrypted, {unencryptedTotal}{' '}
                  unencrypted (from members without keys yet).
                </>
              ) : summary.state === 'encrypted' ? (
                'All participants have published keys. New messages in this conversation are end-to-end encrypted.'
              ) : summary.state === 'partial' ? (
                'Some participants have published keys and others have not updated yet. New messages encrypt for members with keys.'
              ) : (
                'No participants have published encryption keys yet. Messages will automatically encrypt once they open the app.'
              )}{' '}
              <button
                type="button"
                onClick={() => setShowMoreInfo((v) => !v)}
                className="inline font-medium text-primary hover:underline focus:outline-none"
                data-testid="encryption-get-more-info"
              >
                Get more info
              </button>
            </DialogDescription>
          </DialogHeader>

          {showMoreInfo && (
            <div
              data-testid="encryption-more-info-panel"
              className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground space-y-2"
            >
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="font-medium text-foreground">
                    Automatic End-to-End Encryption
                  </p>
                  <p>
                    Nebron automatically encrypts private messages with Signal Protocol keys on each device. If a participant has not opened the app since encryption rolled out, messages fall back to plaintext for them and silently upgrade as soon as their keys are published.
                  </p>
                  <p>
                    Historical plaintext messages remain readable as-is without retroactive encryption.
                  </p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            {onOpenSafetyDetails && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setOpen(false);
                  onOpenSafetyDetails();
                }}
              >
                <ShieldCheck className="w-4 h-4 mr-1.5" />
                Safety number
              </Button>
            )}
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
