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
  const [activeTab, setActiveTab] = React.useState<'encryption' | 'apps'>('apps');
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
      title="Connected Apps"
      description="Manage third-party User Apps authorized via OAuth2 on your account."
    >
      <Card>
          <CardHeader>
            <CardTitle className="text-base">Connected User Apps</CardTitle>
            <CardDescription>
              Third-party apps authorized via OAuth2 to post on your feed or read notifications.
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
    </SettingsSection>
  );
}
