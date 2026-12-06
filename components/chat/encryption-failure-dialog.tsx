'use client';

import * as React from 'react';
import { AlertTriangle, RefreshCw, ShieldOff } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export interface PendingEncryptFailure {
  body: string;
  replyToId?: string;
  forwardOf?: { messageId: string; conversationId: string; senderId?: string };
  error: unknown;
}

export interface EncryptionFailureDialogProps {
  pendingFailure: PendingEncryptFailure | null;
  onRetry: (pending: PendingEncryptFailure) => Promise<void> | void;
  onSendUnencrypted: (pending: PendingEncryptFailure) => Promise<void> | void;
  onCancel: () => void;
}

export function EncryptionFailureDialog({
  pendingFailure,
  onRetry,
  onSendUnencrypted,
  onCancel,
}: EncryptionFailureDialogProps) {
  const [busy, setBusy] = React.useState(false);

  const handleAction = async (fn: () => Promise<void> | void) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(pendingFailure)} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent className="sm:max-w-md" data-testid="e2e-failure-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Encryption Error
          </DialogTitle>
          <DialogDescription>
            Could not encrypt this message. Try again or send unencrypted?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onCancel}
            data-testid="e2e-failure-cancel-btn"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !pendingFailure}
            onClick={() => pendingFailure && void handleAction(() => onSendUnencrypted(pendingFailure))}
            data-testid="e2e-failure-send-plain-btn"
          >
            <ShieldOff className="w-3.5 h-3.5 mr-1.5" />
            Send unencrypted
          </Button>
          <Button
            type="button"
            disabled={busy || !pendingFailure}
            onClick={() => pendingFailure && void handleAction(() => onRetry(pendingFailure))}
            data-testid="e2e-failure-retry-btn"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Retry
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
