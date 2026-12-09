'use client';

import * as React from 'react';
import {
  ShieldCheck,
  Lock,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  KeyRound,
  Loader2,
  Search,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { SettingsSection } from '@/components/settings/settings-section';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { useCrypto } from '@/hooks/use-crypto';
import { keysApi } from '@/lib/keys-api';
import type { SafetyNumberResult } from '@/lib/crypto/types';
import {
  listConnectedUserApps,
  revokeConnectedUserApp,
  type ConnectedUserApp,
} from '@/lib/bot-interactions-api';

export default function SecuritySettingsPage() {
  const {
    status,
    deviceId,
    registrationId,
    identityPublicKey,
    signedPreKeyCreatedAt,
    oneTimePreKeyCount,
    error,
    getOwnSafetyNumber,
    getSafetyNumber,
    rotateSignedPreKeyNow,
    resetEncryption,
  } = useCrypto();

  const [ownSafety, setOwnSafety] = React.useState<SafetyNumberResult | null>(
    null
  );
  const [peerUserId, setPeerUserId] = React.useState('');
  const [peerSafety, setPeerSafety] = React.useState<SafetyNumberResult | null>(
    null
  );
  const [lookingUpPeer, setLookingUpPeer] = React.useState(false);
  const [copiedField, setCopiedField] = React.useState<string | null>(null);
  const [rotating, setRotating] = React.useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = React.useState(false);
  const [resetting, setResetting] = React.useState(false);
  const [registeredDevices, setRegisteredDevices] = React.useState<
    Array<{
      deviceId: string;
      registrationId: number;
      identityPublicKey: string;
      preKeyCount: number;
      createdAt: string;
      updatedAt: string;
    }>
  >([]);
  const [loadingDevices, setLoadingDevices] = React.useState(false);
  const [removingDeviceId, setRemovingDeviceId] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<'encryption' | 'apps'>('encryption');
  const [connectedApps, setConnectedApps] = React.useState<ConnectedUserApp[]>([]);
  const [loadingApps, setLoadingApps] = React.useState(false);
  const [revokingBotId, setRevokingBotId] = React.useState<string | null>(null);

  const loadConnectedApps = React.useCallback(async () => {
    setLoadingApps(true);
    try {
      const apps = await listConnectedUserApps();
      setConnectedApps(apps);
    } finally {
      setLoadingApps(false);
    }
  }, []);

  React.useEffect(() => {
    if (activeTab === 'apps') {
      void loadConnectedApps();
    }
  }, [activeTab, loadConnectedApps]);

  const handleRevokeApp = async (botId: string, name: string) => {
    setRevokingBotId(botId);
    try {
      await revokeConnectedUserApp(botId);
      setConnectedApps((prev) => prev.filter((a) => a.botId !== botId));
      toast({
        title: 'Access revoked',
        description: `${name} can no longer act on your behalf.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Failed to revoke access',
        description: err instanceof Error ? err.message : 'Unable to revoke User App',
      });
    } finally {
      setRevokingBotId(null);
    }
  };

  const loadDevices = React.useCallback(async () => {
    try {
      setLoadingDevices(true);
      const res = await keysApi.getMyDevices();
      setRegisteredDevices(res.devices || []);
    } catch {
      setRegisteredDevices([]);
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  React.useEffect(() => {
    if (status === 'ready') {
      void loadDevices();
    }
  }, [status, loadDevices]);

  const handleRemoveDevice = async (targetDeviceId: string) => {
    try {
      setRemovingDeviceId(targetDeviceId);
      await keysApi.removeDevice(targetDeviceId);
      setRegisteredDevices((prev) => prev.filter((d) => d.deviceId !== targetDeviceId));
      toast({
        title: 'Device removed',
        description: 'New encrypted messages will no longer be delivered to this device.',
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Failed to remove device',
        description: err instanceof Error ? err.message : 'Unable to unlink device',
      });
    } finally {
      setRemovingDeviceId(null);
    }
  };

  React.useEffect(() => {
    let cancelled = false;
    if (status === 'ready') {
      void getOwnSafetyNumber()
        .then((res) => {
          if (!cancelled) setOwnSafety(res);
        })
        .catch(() => {
          if (!cancelled) setOwnSafety(null);
        });
    } else {
      setOwnSafety(null);
    }
    return () => {
      cancelled = true;
    };
  }, [status, identityPublicKey, getOwnSafetyNumber]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1500);
      toast({ title: `${label} copied` });
    } catch {
      toast({ variant: 'destructive', title: 'Unable to copy to clipboard' });
    }
  };

  const handleLookupPeer = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = peerUserId.trim();
    if (!target) return;
    setLookingUpPeer(true);
    setPeerSafety(null);
    try {
      const result = await getSafetyNumber(target);
      setPeerSafety(result);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Safety number unavailable',
        description:
          err instanceof Error
            ? err.message
            : 'Could not compute peer safety number',
      });
    } finally {
      setLookingUpPeer(false);
    }
  };

  const handleRotatePreKey = async () => {
    setRotating(true);
    try {
      await rotateSignedPreKeyNow();
      toast({
        title: 'Signed prekey rotated',
        description: 'A new Signal signed prekey has been published.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Rotation failed',
        description: err instanceof Error ? err.message : 'Unable to rotate key',
      });
    } finally {
      setRotating(false);
    }
  };

  const handleResetEncryption = async () => {
    setResetting(true);
    try {
      await resetEncryption();
      setResetConfirmOpen(false);
      setPeerSafety(null);
      toast({
        title: 'Encryption keys reset',
        description:
          'Generated a new Signal identity keypair and cleared local encrypted key storage.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Reset failed',
        description:
          err instanceof Error ? err.message : 'Failed to reset encryption keys',
      });
    } finally {
      setResetting(false);
    }
  };

  const safetyGridBlocks = (formatted: string) =>
    formatted.split(' ').filter(Boolean);

  return (
    <SettingsSection
      title="Security & Connected Apps"
      description="Manage end-to-end encryption keys, safety numbers, devices, and authorized User Apps."
    >
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'encryption' ? 'default' : 'ghost'}
          onClick={() => setActiveTab('encryption')}
        >
          Encryption & Devices
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'apps' ? 'default' : 'ghost'}
          onClick={() => setActiveTab('apps')}
        >
          Connected Apps
        </Button>
      </div>

      {activeTab === 'apps' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connected User Apps</CardTitle>
            <CardDescription>
              Third-party apps authorized via OAuth2 to post on your feed or read notifications. User
              Apps are strictly blocked from E2E encrypted chats.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingApps ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading connected apps...
              </div>
            ) : connectedApps.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                No connected User Apps have access to your account.
              </p>
            ) : (
              connectedApps.map((app) => (
                <div
                  key={app.botId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">{app.name}</span>
                      {app.isVerified && <Badge variant="secondary">Verified</Badge>}
                    </div>
                    {app.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {app.description}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {app.scopes.map((sc) => (
                        <Badge key={sc} variant="outline" className="text-[11px] font-mono">
                          {sc}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={revokingBotId === app.botId}
                    onClick={() => void handleRevokeApp(app.botId, app.name)}
                  >
                    {revokingBotId === app.botId ? 'Revoking...' : 'Revoke Access'}
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : (
        <>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Signal Protocol Status
            </CardTitle>
            <CardDescription>
              Keys are generated inside a dedicated Web Worker and stored locally
              in IndexedDB. Private key bytes never leave the worker context.
            </CardDescription>
          </div>
          <Badge
            variant={status === 'ready' ? 'default' : 'secondary'}
            className="shrink-0 capitalize"
          >
            {status === 'ready' ? 'Active' : status}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="rounded-lg border p-3 space-y-1">
              <div className="text-xs text-muted-foreground">Device ID</div>
              <div className="font-mono text-xs break-all text-foreground">
                {deviceId ?? 'Initializing...'}
              </div>
            </div>
            <div className="rounded-lg border p-3 space-y-1">
              <div className="text-xs text-muted-foreground">
                Registration ID &amp; Prekeys
              </div>
              <div className="text-foreground font-medium">
                {registrationId !== null
                  ? `#${registrationId} · ${oneTimePreKeyCount} one-time prekeys`
                  : 'Pending registration'}
              </div>
            </div>
            <div className="rounded-lg border p-3 space-y-1 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Public Identity Key
                </span>
                {identityPublicKey ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs"
                    onClick={() =>
                      void handleCopy('Identity public key', identityPublicKey)
                    }
                  >
                    {copiedField === 'Identity public key' ? (
                      <Check className="h-3.5 w-3.5 mr-1" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 mr-1" />
                    )}
                    Copy
                  </Button>
                ) : null}
              </div>
              <div className="font-mono text-xs break-all text-foreground">
                {identityPublicKey ?? 'Unavailable'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-muted-foreground">
              {signedPreKeyCreatedAt
                ? `Signed prekey created ${new Date(
                    signedPreKeyCreatedAt
                  ).toLocaleString()} (rotates every 7 days)`
                : 'Signed prekey schedule pending'}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={status !== 'ready' || rotating}
              onClick={() => void handleRotatePreKey()}
            >
              {rotating ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              Rotate Signed Prekey
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-5 w-5 text-primary" />
            Safety Number Verification
          </CardTitle>
          <CardDescription>
            Compare your 60-digit Signal safety number with another user
            out-of-band to verify end-to-end encryption keys.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {ownSafety ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">
                  Your Local Identity Fingerprint
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={() =>
                    void handleCopy('Own safety number', ownSafety.formatted)
                  }
                >
                  {copiedField === 'Own safety number' ? (
                    <Check className="h-3.5 w-3.5 mr-1" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 mr-1" />
                  )}
                  Copy
                </Button>
              </div>
              <div
                data-testid="own-safety-number"
                className="grid grid-cols-4 sm:grid-cols-6 gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-sm tracking-wider text-center"
              >
                {safetyGridBlocks(ownSafety.formatted).map((block, idx) => (
                  <span key={`${block}-${idx}`}>{block}</span>
                ))}
              </div>
            </div>
          ) : null}

          <form onSubmit={handleLookupPeer} className="space-y-3">
            <Label htmlFor="peer-user-id">Verify Safety Number with User ID</Label>
            <div className="flex gap-2">
              <Input
                id="peer-user-id"
                value={peerUserId}
                onChange={(e) => setPeerUserId(e.target.value)}
                placeholder="Enter recipient user ID"
                disabled={status !== 'ready' || lookingUpPeer}
              />
              <Button
                type="submit"
                disabled={
                  status !== 'ready' || lookingUpPeer || !peerUserId.trim()
                }
              >
                {lookingUpPeer ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Search className="h-4 w-4 mr-2" />
                )}
                Compute
              </Button>
            </div>
          </form>

          {peerSafety ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">
                  Peer Safety Number ({peerUserId.trim()})
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  onClick={() =>
                    void handleCopy('Peer safety number', peerSafety.formatted)
                  }
                >
                  {copiedField === 'Peer safety number' ? (
                    <Check className="h-3.5 w-3.5 mr-1" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 mr-1" />
                  )}
                  Copy
                </Button>
              </div>
              <div
                data-testid="peer-safety-number"
                className="grid grid-cols-4 sm:grid-cols-6 gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-sm tracking-wider text-center"
              >
                {safetyGridBlocks(peerSafety.formatted).map((block, idx) => (
                  <span key={`${block}-${idx}`}>{block}</span>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Smartphone className="h-5 w-5" />
            Linked Encryption Devices
          </CardTitle>
          <CardDescription>
            Every device maintains its own Signal identity session. Removing a
            device prevents it from decrypting future messages.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingDevices ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading registered devices...
            </div>
          ) : registeredDevices.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No registered encryption devices found yet.
            </p>
          ) : (
            <div className="divide-y rounded-lg border">
              {registeredDevices.map((dev) => {
                const isCurrent = dev.deviceId === deviceId;
                return (
                  <div
                    key={dev.deviceId}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs truncate">
                          {dev.deviceId}
                        </span>
                        {isCurrent && (
                          <Badge variant="secondary" className="text-[10px]">
                            This device
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Reg ID #{dev.registrationId} · Prekeys: {dev.preKeyCount}
                      </p>
                    </div>
                    {!isCurrent && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-destructive hover:text-destructive"
                        disabled={removingDeviceId === dev.deviceId}
                        onClick={() => void handleRemoveDevice(dev.deviceId)}
                      >
                        {removingDeviceId === dev.deviceId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span className="ml-1 text-xs">Unlink</span>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-destructive">
            <KeyRound className="h-5 w-5" />
            Reset Encryption Keys
          </CardTitle>
          <CardDescription>
            Generates a new Signal identity keypair and wipes locally stored
            sessions and encrypted IndexedDB messages on this device. Contacts
            will see a safety number change.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            disabled={status === 'initializing' || resetting}
            onClick={() => setResetConfirmOpen(true)}
          >
            Reset Device Identity
          </Button>
        </CardContent>
      </Card>

      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Reset Encryption Identity?
            </DialogTitle>
            <DialogDescription>
              This action permanently deletes the non-extractable AES-GCM local
              storage key, Signal identity keypair, and active sessions in this
              browser profile, then registers a new key bundle.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setResetConfirmOpen(false)}
              disabled={resetting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleResetEncryption()}
              disabled={resetting}
            >
              {resetting ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : null}
              Confirm Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </>
      )}
    </SettingsSection>
  );
}
