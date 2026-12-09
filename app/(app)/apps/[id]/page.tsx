'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Lock,
  Plus,
  ShieldAlert,
  Terminal,
  UserPlus,
} from 'lucide-react';
import {
  authorizeUserApp,
  getDirectoryAppDetail,
  installBotInSpace,
  type DirectoryAppItem,
} from '@/lib/bot-interactions-api';
import { useMySpaces } from '@/hooks/useSpaces';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export default function AppDirectoryProfilePage() {
  const params = useParams<{ id: string }>();
  const appId = params?.id || '';
  const { data: mySpaces = [] } = useMySpaces();

  const [app, setApp] = React.useState<DirectoryAppItem | null>(null);
  const [commands, setCommands] = React.useState<
    Array<{ id: string; name: string; description: string; type: string }>
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = React.useState('');
  const [busySpace, setBusySpace] = React.useState(false);
  const [busyAccount, setBusyAccount] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!appId) return;
    setLoading(true);
    setError(null);
    getDirectoryAppDetail(appId)
      .then((res) => {
        setApp(res.app);
        setCommands(res.commands || []);
      })
      .catch((err: any) => setError(err?.message || 'App not found'))
      .finally(() => setLoading(false));
  }, [appId]);

  React.useEffect(() => {
    if (!selectedSpaceId && mySpaces.length > 0) {
      setSelectedSpaceId(mySpaces[0].id);
    }
  }, [mySpaces, selectedSpaceId]);

  const selectedSpace = mySpaces.find((s) => s.id === selectedSpaceId);

  const handleAddToSpace = async () => {
    if (!app || !selectedSpaceId) return;
    setBusySpace(true);
    setFeedback(null);
    try {
      const res = await installBotInSpace(app.id, selectedSpaceId);
      setFeedback(
        res.spaceEncryptionEnabled
          ? `Added ${app.name} to ${selectedSpace?.name}. Note: E2E encryption is enabled there so the bot cannot read encrypted messages.`
          : `Added ${app.name} to ${selectedSpace?.name}.`
      );
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to install bot in Space');
    } finally {
      setBusySpace(false);
    }
  };

  const handleAddToAccount = async () => {
    if (!app) return;
    setBusyAccount(true);
    setFeedback(null);
    try {
      await authorizeUserApp(app.id);
      setFeedback(
        `Authorized ${app.name} on your account cleanly. Manage or revoke anytime in Security Settings.`
      );
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to authorize User App');
    } finally {
      setBusyAccount(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <Link
        href="/apps"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to App Directory
      </Link>

      {loading ? (
        <div className="h-48 rounded-xl border border-border bg-card animate-pulse" />
      ) : error || !app ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive">
          {error || 'App not found'}
        </div>
      ) : (
        <div className="space-y-6">
          {!app.isVerified && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>This bot is unverified. Review requested permissions carefully before installing.</span>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center overflow-hidden shrink-0">
                {app.avatarUrl ? (
                  <img src={app.avatarUrl} alt={app.name} className="w-full h-full object-cover" />
                ) : (
                  <Bot className="w-8 h-8 text-indigo-500" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold">{app.name}</h1>
                  <Badge variant="secondary">BOT</Badge>
                  {app.isVerified && (
                    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Verified
                    </Badge>
                  )}
                  <Badge variant="outline">{app.category}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {app.description || 'No description provided.'}
                </p>
                <div className="text-xs text-muted-foreground">
                  Installed across {app.installCount} Spaces & accounts
                </div>
              </div>
            </div>

            {feedback && (
              <div className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-700 dark:text-indigo-200">
                {feedback}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
                <h2 className="text-sm font-semibold">Add to Server (Space)</h2>
                {mySpaces.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Join or create a Space first to install bots in it.
                  </p>
                ) : (
                  <>
                    <select
                      value={selectedSpaceId}
                      onChange={(e) => setSelectedSpaceId(e.target.value)}
                      className="w-full h-9 rounded-md border border-border bg-card px-3 text-xs"
                    >
                      {mySpaces.map((space) => (
                        <option key={space.id} value={space.id}>
                          {space.name} {space.encryptionEnabled ? '(E2E)' : ''}
                        </option>
                      ))}
                    </select>
                    {selectedSpace?.encryptionEnabled && (
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-300">
                        <Lock className="w-3.5 h-3.5" />
                        E2E enabled: bot cannot read encrypted channel messages.
                      </div>
                    )}
                    <Button
                      onClick={() => void handleAddToSpace()}
                      disabled={busySpace || !selectedSpaceId}
                      className="w-full gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      {busySpace ? 'Installing...' : 'Add to Server'}
                    </Button>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
                <h2 className="text-sm font-semibold">Add to My Account (User App)</h2>
                <p className="text-xs text-muted-foreground">
                  {app.user_app_scopes.length > 0
                    ? `Requested scopes: ${app.user_app_scopes.join(', ')}`
                    : 'Delegates your identity safely outside E2E encrypted chats.'}
                </p>
                <Button
                  variant="outline"
                  onClick={() => void handleAddToAccount()}
                  disabled={busyAccount}
                  className="w-full gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  {busyAccount ? 'Authorizing...' : 'Add to My Account'}
                </Button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-indigo-500" />
              <h2 className="text-base font-semibold">Available Triggers & Commands ({commands.length})</h2>
            </div>
            {commands.length === 0 ? (
              <p className="text-xs text-muted-foreground">No public commands registered yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {commands.map((cmd) => (
                  <div
                    key={cmd.id}
                    className="rounded-lg border border-border/80 bg-background/50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-xs font-semibold text-indigo-500">/{cmd.name}</code>
                      <Badge variant="outline" className="text-[10px]">
                        {cmd.type}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{cmd.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
