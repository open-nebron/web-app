'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Bot,
  CheckCircle2,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { hasPermission, parsePermissions, PermissionBits } from '@nebron/permissions';
import { apiFetch } from '@/lib/api';
import { spacesApi, type Space } from '@/lib/spaces-api';
import { useAuthStore } from '@/lib/auth-store';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';

interface BotPublicProfile {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  ownerId: string;
  flags: number;
  isVerified: boolean;
  isBot: true;
}

const PERMISSION_LABELS: Array<{ bit: bigint; label: string; description: string }> = [
  {
    bit: PermissionBits.ADMINISTRATOR,
    label: 'Administrator',
    description: 'Full access to manage channels, roles, and members in the Space.',
  },
  {
    bit: PermissionBits.VIEW_CHANNEL,
    label: 'Read Messages',
    description: 'View channels and read message history in unencrypted channels.',
  },
  {
    bit: PermissionBits.SEND_MESSAGES,
    label: 'Send Messages',
    description: 'Send messages, rich embeds, and interactive components in channels.',
  },
  {
    bit: PermissionBits.MANAGE_MESSAGES,
    label: 'Manage Messages',
    description: 'Delete or pin messages sent by members.',
  },
  {
    bit: PermissionBits.MANAGE_ROLES,
    label: 'Manage Roles',
    description: 'Assign and remove Space roles for members.',
  },
  {
    bit: PermissionBits.MANAGE_CHANNELS,
    label: 'Manage Channels',
    description: 'Create, edit, and reorder Space channels.',
  },
  {
    bit: PermissionBits.MANAGE_SPACE,
    label: 'Manage Space',
    description: 'Update Space name, icon, and general configuration.',
  },
  {
    bit: PermissionBits.EMBED_LINKS,
    label: 'Embed Links',
    description: 'Attach formatted link cards and images.',
  },
  {
    bit: PermissionBits.ADD_REACTIONS,
    label: 'Add Reactions',
    description: 'React to messages inside channels.',
  },
  {
    bit: PermissionBits.KICK_MEMBERS,
    label: 'Kick Members',
    description: 'Remove members from the Space.',
  },
  {
    bit: PermissionBits.BAN_MEMBERS,
    label: 'Ban Members',
    description: 'Ban members from rejoining the Space.',
  },
];

export default function BotAuthorizePage() {
  const params = useParams<{ clientId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const authStatus = useAuthStore((s) => s.status);

  const clientId = params?.clientId ?? '';
  const permissionsParam = searchParams.get('permissions') || '0';
  const redirectUri = searchParams.get('redirect_uri') || '';

  const [bot, setBot] = useState<BotPublicProfile | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [installedSpaceId, setInstalledSpaceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestedPermissionsList = useMemo(() => {
    let bitfield = BigInt(0);
    try {
      bitfield = parsePermissions(permissionsParam);
    } catch {
      bitfield = BigInt(0);
    }
    return PERMISSION_LABELS.filter((item) => hasPermission(bitfield, item.bit));
  }, [permissionsParam]);

  const selectedSpace = useMemo(
    () => spaces.find((s) => s.id === selectedSpaceId) ?? null,
    [spaces, selectedSpaceId]
  );

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      if (!clientId) return;
      setLoading(true);
      setError(null);
      try {
        const botRes = await apiFetch<{ bot: BotPublicProfile }>(
          `/api/bots/bots/${encodeURIComponent(clientId)}`
        );
        if (!cancelled) {
          setBot(botRes.bot);
        }

        if (authStatus === 'authenticated') {
          const mySpaces = await spacesApi.listMySpaces().catch(() => []);
          if (!cancelled) {
            setSpaces(mySpaces);
            if (mySpaces.length > 0) {
              setSelectedSpaceId(mySpaces[0].id);
            }
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Bot application not found');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void loadData();
    return () => {
      cancelled = true;
    };
  }, [clientId, authStatus]);

  const handleConfirmInstall = async () => {
    if (!selectedSpaceId || !bot) return;
    setInstalling(true);
    setError(null);
    try {
      await apiFetch(`/api/bots/bots/${encodeURIComponent(bot.id)}/install`, {
        method: 'POST',
        body: JSON.stringify({
          targetId: selectedSpaceId,
          targetType: 'space',
          permissions: permissionsParam,
        }),
      });
      setInstalledSpaceId(selectedSpaceId);
      toast({
        title: 'Bot installed',
        description: `${bot.name} has been added to ${selectedSpace?.name || 'the Space'}.`,
      });
      if (redirectUri && /^https?:\/\//i.test(redirectUri)) {
        const sep = redirectUri.includes('?') ? '&' : '?';
        window.location.href = `${redirectUri}${sep}space_id=${encodeURIComponent(selectedSpaceId)}&bot_id=${encodeURIComponent(bot.id)}`;
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to install bot');
    } finally {
      setInstalling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
        Loading application details...
      </div>
    );
  }

  if (error && !bot) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 text-red-500 mx-auto" />
          <h1 className="text-base font-semibold">Application Not Available</h1>
          <p className="text-xs text-muted-foreground">{error}</p>
          <Button variant="outline" onClick={() => router.push('/')}>
            Return Home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-xl overflow-hidden">
        <div className="p-6 border-b border-border flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
            {bot?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bot.avatarUrl}
                alt={bot.name}
                className="w-12 h-12 rounded-2xl object-cover"
              />
            ) : (
              <Bot className="w-6 h-6 text-indigo-500" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-foreground truncate">{bot?.name}</h1>
              <span className="inline-flex items-center rounded bg-indigo-600 text-white px-1.5 py-0.5 text-[10px] font-bold uppercase">
                [BOT]
              </span>
              {bot?.isVerified && (
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {bot?.description || 'An external Nebron application requesting access to a Space.'}
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {installedSpaceId ? (
            <div className="space-y-4 text-center py-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold">
                  {bot?.name} added to {selectedSpace?.name || 'Space'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Permissions and slash commands are now active for this Space.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                <Button onClick={() => router.push(`/spaces/${installedSpaceId}`)}>
                  Open Space
                </Button>
                <Button variant="outline" onClick={() => setInstalledSpaceId(null)}>
                  Install to Another Space
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Shield className="w-3.5 h-3.5 text-indigo-500" />
                  <span>This bot is requesting the following permissions:</span>
                </div>
                {requestedPermissionsList.length === 0 ? (
                  <p className="text-xs text-muted-foreground rounded-lg border px-3 py-2">
                    Basic identity & slash commands only (no elevated Space permissions).
                  </p>
                ) : (
                  <div className="rounded-xl border border-border/80 bg-muted/30 divide-y divide-border/60">
                    {requestedPermissionsList.map((perm) => (
                      <div key={perm.label} className="px-3.5 py-2.5 flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-xs font-semibold text-foreground">{perm.label}</div>
                          <div className="text-[11px] text-muted-foreground">{perm.description}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {authStatus !== 'authenticated' ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs space-y-2">
                  <p className="font-medium text-foreground">
                    Sign in to select a Space and authorize this bot.
                  </p>
                  <Link
                    href={`/login?next=${encodeURIComponent(`/bots/authorize/${clientId}?permissions=${permissionsParam}`)}`}
                    className="inline-flex items-center rounded-md bg-primary text-primary-foreground px-3 py-1.5 font-medium"
                  >
                    Sign In to Continue
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-foreground">
                    Add to Space
                  </label>
                  {spaces.length === 0 ? (
                    <p className="text-xs text-muted-foreground rounded-lg border px-3 py-2.5">
                      No Spaces available. Create a Space first before authorizing a bot.
                    </p>
                  ) : (
                    <select
                      value={selectedSpaceId}
                      onChange={(e) => setSelectedSpaceId(e.target.value)}
                      aria-label="Select Space"
                      className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    >
                      {spaces.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.name}
                          {sp.encryptionEnabled ? ' (E2E Encrypted)' : ''}
                        </option>
                      ))}
                    </select>
                  )}

                  {selectedSpace?.encryptionEnabled && (
                    <div
                      data-testid="e2e-bot-warning"
                      className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300"
                    >
                      <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        E2E Encryption is enabled here. Bots cannot read content.
                      </span>
                    </div>
                  )}

                  {error && (
                    <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-500">
                      {error}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={() => router.back()} disabled={installing}>
                      Cancel
                    </Button>
                    <Button
                      onClick={() => void handleConfirmInstall()}
                      disabled={installing || !selectedSpaceId}
                    >
                      {installing ? 'Authorizing...' : 'Authorize & Install'}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
