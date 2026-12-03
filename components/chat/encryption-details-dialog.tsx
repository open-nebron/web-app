'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from '@/components/ui/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useCrypto } from '@/hooks/use-crypto';
import {
  encodeSafetyQrPayload,
  generateSafetyQrDataUrl,
} from '@/lib/crypto/safety-verification';
import type {
  PeerVerificationState,
  SafetyNumberResult,
} from '@/lib/crypto/types';

interface EncryptionDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  peerUserId: string;
  peerTitle: string;
}

export function EncryptionDetailsDialog({
  open,
  onOpenChange,
  peerUserId,
  peerTitle,
}: EncryptionDetailsDialogProps) {
  const queryClient = useQueryClient();
  const {
    inspectPeerSafety,
    setPeerVerified,
    verifyPeerQr,
    acknowledgeIdentityChange,
  } = useCrypto();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [peerIdentityPublicKey, setPeerIdentityPublicKey] = useState<string | null>(null);
  const [safetyResult, setSafetyResult] = useState<SafetyNumberResult | null>(null);
  const [verification, setVerification] = useState<PeerVerificationState | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [scannedInput, setScannedInput] = useState('');
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !peerUserId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setQrDataUrl(null);
    setScannedInput('');

    void inspectPeerSafety(peerUserId)
      .then(async (res) => {
        if (cancelled) return;
        setPeerIdentityPublicKey(res.peerIdentityPublicKey);
        setSafetyResult(res.safetyNumber);
        setVerification(res.verification);
        const dataUrl = await generateSafetyQrDataUrl({
          peerUserId,
          scannableBase64: res.safetyNumber.scannableBase64,
        });
        if (!cancelled) {
          setQrDataUrl(dataUrl);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Safety number unavailable'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, peerUserId, inspectPeerSafety]);

  const updateCache = (next: PeerVerificationState) => {
    setVerification(next);
    queryClient.setQueryData(['peer-verification', peerUserId], {
      peerIdentityPublicKey,
      safetyNumber: safetyResult,
      verification: next,
    });
  };

  const handleToggleManualVerify = async () => {
    if (!peerIdentityPublicKey) return;
    try {
      setSavingManual(true);
      const nextVerified = !verification?.verified;
      const next = await setPeerVerified({
        peerUserId,
        peerIdentityPublicKey,
        verified: nextVerified,
      });
      updateCache(next);
      toast({
        title: nextVerified ? 'Safety number verified' : 'Verification cleared',
        description: nextVerified
          ? `${peerTitle} is marked verified on this device.`
          : 'You can re-verify at any time.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Verification update failed',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    } finally {
      setSavingManual(false);
    }
  };

  const handleVerifyQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!peerIdentityPublicKey || !scannedInput.trim()) return;
    try {
      setVerifyingQr(true);
      const res = await verifyPeerQr({
        peerUserId,
        peerIdentityPublicKey,
        scannedText: scannedInput.trim(),
      });
      if (res.matched && res.verification) {
        updateCache(res.verification);
        setScannedInput('');
        toast({
          title: 'QR Safety Number Verified',
          description: `Cryptographic fingerprint matched ${peerTitle}.`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Safety number mismatch',
          description:
            'The scanned or pasted QR fingerprint does not match this conversation.',
        });
      }
    } finally {
      setVerifyingQr(false);
    }
  };

  const handleDismissIdentityWarning = async () => {
    if (!peerIdentityPublicKey) return;
    const next = await acknowledgeIdentityChange({
      peerUserId,
      peerIdentityPublicKey,
    });
    updateCache(next);
  };

  const handleCopyNumber = async () => {
    if (!safetyResult) return;
    await navigator.clipboard.writeText(safetyResult.formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
    toast({ title: 'Safety number copied' });
  };

  const qrShareString = safetyResult
    ? encodeSafetyQrPayload({
        peerUserId,
        scannableBase64: safetyResult.scannableBase64,
      })
    : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" data-testid="encryption-details-dialog">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-500" />
              Encryption Details
            </DialogTitle>
            {verification?.verified ? (
              <Badge
                data-testid="verification-status-badge"
                className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                variant="outline"
              >
                <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                Verified
              </Badge>
            ) : (
              <Badge
                data-testid="verification-status-badge"
                variant="secondary"
                className="text-muted-foreground"
              >
                <ShieldAlert className="w-3.5 h-3.5 mr-1" />
                Not verified
              </Badge>
            )}
          </div>
          <DialogDescription>
            Messages with {peerTitle} use Signal Protocol (X3DH + Double Ratchet + Kyber1024). Verify your 60-digit safety number to guard against key substitution.
          </DialogDescription>
        </DialogHeader>

        {verification?.identityChanged && (
          <div
            data-testid="identity-changed-dialog-alert"
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <p className="font-medium">
                Security code changed. Verify before sending sensitive information.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => void handleDismissIdentityWarning()}
            >
              Acknowledge change
            </Button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Computing safety number...
          </div>
        ) : error ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        ) : safetyResult ? (
          <Tabs defaultValue="manual" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="manual">Compare Numbers</TabsTrigger>
              <TabsTrigger value="qr">
                <QrCode className="w-3.5 h-3.5 mr-1.5" />
                QR Code
              </TabsTrigger>
            </TabsList>

            <TabsContent value="manual" className="space-y-4 pt-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">
                  60-digit safety number
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={() => void handleCopyNumber()}
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 mr-1" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 mr-1" />
                  )}
                  Copy
                </Button>
              </div>

              <div
                data-testid="dialog-safety-number"
                className="grid grid-cols-4 gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-sm tracking-wider text-center"
              >
                {safetyResult.formatted
                  .split(' ')
                  .filter(Boolean)
                  .map((block, idx) => (
                    <span key={`${block}-${idx}`}>{block}</span>
                  ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-muted-foreground">
                  Stored locally in this browser profile only.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant={verification?.verified ? 'outline' : 'default'}
                  onClick={() => void handleToggleManualVerify()}
                  disabled={savingManual}
                  data-testid="toggle-verify-button"
                >
                  {savingManual && (
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  )}
                  {verification?.verified ? 'Unmark verified' : 'Mark as verified'}
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="qr" className="space-y-4 pt-3">
              <div className="flex flex-col items-center gap-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Safety number QR code"
                    data-testid="safety-qr-image"
                    className="w-44 h-44 rounded-lg border bg-white p-2"
                  />
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={async () => {
                    await navigator.clipboard.writeText(qrShareString);
                    toast({ title: 'QR code payload copied' });
                  }}
                >
                  <Copy className="w-3.5 h-3.5 mr-1.5" />
                  Copy QR fingerprint payload
                </Button>
              </div>

              <form onSubmit={handleVerifyQr} className="space-y-2 border-t pt-3">
                <Label htmlFor="scanned-qr-input" className="text-xs">
                  Verify peer&apos;s scanned QR payload
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="scanned-qr-input"
                    value={scannedInput}
                    onChange={(e) => setScannedInput(e.target.value)}
                    placeholder="Paste scanned nebron://safety-number?... or fingerprint"
                    className="text-xs h-8"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-8 text-xs shrink-0"
                    disabled={verifyingQr || !scannedInput.trim()}
                  >
                    {verifyingQr ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                    ) : null}
                    Verify QR
                  </Button>
                </div>
              </form>
            </TabsContent>
          </Tabs>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
