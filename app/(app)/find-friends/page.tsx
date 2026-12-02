'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  HelpCircle,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/use-toast';
import { FollowButton } from '@/components/social/FollowButton';
import { VerifiedBadge } from '@/components/social/verified-badge';
import {
  contactsApi,
  getSavedContactsLastSync,
  MAX_CONTACT_CSV_BYTES,
  parseContactsCsvPreview,
  saveContactsLastSync,
  type ContactsUploadResponse,
  type CsvPreviewSummary,
} from '@/lib/contacts-api';
import { socialApi } from '@/lib/social-api';

export default function FindFriendsPage() {
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedCsv, setPastedCsv] = useState('');
  const [preview, setPreview] = useState<CsvPreviewSummary | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [showGoogleHelp, setShowGoogleHelp] = useState(false);

  const [uploadResult, setUploadResult] = useState<ContactsUploadResponse | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [followingAll, setFollowingAll] = useState(false);
  const [followedIdsOverride, setFollowedIdsOverride] = useState<Record<string, boolean>>({});
  const [invitedEmailSet, setInvitedEmailSet] = useState<Record<string, boolean>>({});
  const [localLastSynced, setLocalLastSynced] = useState<string | null>(null);

  useEffect(() => {
    setLocalLastSynced(getSavedContactsLastSync());
  }, []);

  const { data: latestServerSync } = useQuery({
    queryKey: ['contacts-latest-sync'],
    queryFn: () => contactsApi.getLatestSync(),
    staleTime: 60 * 1000,
  });

  const { data: sentInvites = [], refetch: refetchInvites } = useQuery({
    queryKey: ['contacts-invites'],
    queryFn: () => contactsApi.listInvites(),
    staleTime: 30 * 1000,
  });

  const lastSyncedIso = useMemo(() => {
    const candidates = [uploadResult?.uploadedAt, latestServerSync?.lastUploadedAt, localLastSynced].filter(
      (v): v is string => Boolean(v)
    );
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return candidates[0];
  }, [uploadResult?.uploadedAt, latestServerSync?.lastUploadedAt, localLastSynced]);

  const handleFileChange = async (file: File | null) => {
    setSelectedFile(file);
    setParseError(null);
    setPreview(null);
    if (!file) return;

    if (file.size > MAX_CONTACT_CSV_BYTES) {
      setParseError('CSV file must not exceed 5 MB.');
      return;
    }

    try {
      const text = await file.text();
      setPastedCsv('');
      setPreview(parseContactsCsvPreview(text));
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Invalid CSV file.');
    }
  };

  const handlePasteChange = (text: string) => {
    setPastedCsv(text);
    setSelectedFile(null);
    setParseError(null);
    if (!text.trim()) {
      setPreview(null);
      return;
    }
    try {
      setPreview(parseContactsCsvPreview(text));
    } catch (err) {
      setPreview(null);
      setParseError(err instanceof Error ? err.message : 'Invalid CSV text.');
    }
  };

  const handleConfirmSync = async () => {
    if (!selectedFile && !pastedCsv.trim()) return;
    setIsUploading(true);
    try {
      const res = selectedFile
        ? await contactsApi.uploadCsvFile(selectedFile)
        : await contactsApi.uploadCsvText(pastedCsv);

      setUploadResult(res);
      setLocalLastSynced(res.uploadedAt);
      saveContactsLastSync(res.uploadedAt);
      queryClient.invalidateQueries({ queryKey: ['contacts-latest-sync'] });
      toast({
        title: 'Contacts matched',
        description: `Found ${res.matched.length} ${res.matched.length === 1 ? 'friend' : 'friends'} on Nebron.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Contact sync failed',
        description: err instanceof Error ? err.message : 'Could not process contacts CSV.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFollowAll = async () => {
    if (!uploadResult) return;
    const toFollow = uploadResult.matched.filter(
      (u) => !(followedIdsOverride[u.userId] ?? u.isFollowing)
    );
    if (toFollow.length === 0) return;

    setFollowingAll(true);
    try {
      await Promise.all(toFollow.map((u) => socialApi.follow(u.userId)));
      const next: Record<string, boolean> = { ...followedIdsOverride };
      for (const u of toFollow) next[u.userId] = true;
      setFollowedIdsOverride(next);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      toast({
        title: 'Followed all friends',
        description: `Followed ${toFollow.length} ${toFollow.length === 1 ? 'person' : 'people'}.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Follow all failed',
        description: err instanceof Error ? err.message : 'Some follows did not complete.',
      });
    } finally {
      setFollowingAll(false);
    }
  };

  const inviteMutation = useMutation({
    mutationFn: (emails: string[]) => contactsApi.sendInvites(emails),
    onSuccess: (data, emails) => {
      const next: Record<string, boolean> = { ...invitedEmailSet };
      for (const e of emails) {
        if (!data.failed.includes(e)) {
          next[e.toLowerCase()] = true;
        }
      }
      setInvitedEmailSet(next);
      refetchInvites();
      toast({
        title: data.sent > 0 ? 'Invites sent' : 'Invite error',
        description:
          data.sent > 0
            ? `Sent ${data.sent} invitation${data.sent === 1 ? '' : 's'}.`
            : 'No invites could be delivered.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Invite failed',
        description: err instanceof Error ? err.message : 'Could not send invite.',
      });
    },
  });

  const knownInvitedEmails = useMemo(() => {
    const set = new Set<string>(
      Object.entries(invitedEmailSet)
        .filter(([, v]) => v)
        .map(([k]) => k)
    );
    for (const inv of sentInvites) {
      if (inv.email) set.add(inv.email.toLowerCase());
    }
    return set;
  }, [invitedEmailSet, sentInvites]);

  return (
    <div>
      <AppHeader title="Find Friends" />

      <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <UserPlus className="w-6 h-6 text-primary" />
              Find Friends from Contacts
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Upload a CSV export from Google Contacts, Apple Contacts, or Excel to match friends on Nebron.
            </p>
          </div>

          {lastSyncedIso && (
            <Badge variant="secondary" className="gap-1.5 py-1 px-2.5 text-xs" data-testid="contacts-last-synced">
              <Clock className="w-3.5 h-3.5" />
              Last synced {formatDistanceToNow(new Date(lastSyncedIso), { addSuffix: true })}
            </Badge>
          )}
        </div>

        {/* Upload / Paste Card */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-primary" />
                  1. Upload or Paste CSV
                </CardTitle>
                <CardDescription>
                  Supports <code className="text-xs">name,email,phone</code> or Google Contacts exports (max 5,000 rows, 5 MB).
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowGoogleHelp((prev) => !prev)}
                className="gap-1.5 text-xs"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                How to export from Google Contacts
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {showGoogleHelp && (
              <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-foreground">Exporting from Google Contacts:</p>
                <p>1. Open Google Contacts &rarr; click <strong>Export</strong> in the left sidebar.</p>
                <p>2. Select <strong>Google CSV</strong> format and download <code className="text-[11px]">contacts.csv</code>.</p>
                <p>3. Upload that file below. Emails and phone numbers are SHA-256 hashed with a server salt before matching.</p>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="contacts-csv-file">Choose CSV file</Label>
                <Input
                  id="contacts-csv-file"
                  type="file"
                  accept=".csv,text/csv"
                  data-testid="contacts-csv-input"
                  onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contacts-csv-paste">Or paste CSV rows</Label>
                <Textarea
                  id="contacts-csv-paste"
                  rows={3}
                  value={pastedCsv}
                  onChange={(e) => handlePasteChange(e.target.value)}
                  placeholder={'name,email,phone\nAlice,alice@example.com,+15551234567'}
                  className="font-mono text-xs"
                  data-testid="contacts-csv-textarea"
                />
              </div>
            </div>

            {parseError && (
              <p className="text-xs text-destructive font-medium" role="alert">
                {parseError}
              </p>
            )}

            {preview && (
              <div className="space-y-3 rounded-xl border bg-muted/20 p-3" data-testid="contacts-csv-preview">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    Preview (showing {preview.previewRows.length} of {preview.totalRows} rows)
                  </span>
                  <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    No plaintext contact list stored
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="py-1 pr-3 font-medium">Name</th>
                        <th className="py-1 pr-3 font-medium">Email</th>
                        <th className="py-1 font-medium">Phone</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.previewRows.map((row, idx) => (
                        <tr key={idx} className="border-b last:border-0">
                          <td className="py-1 pr-3">{row.name || '—'}</td>
                          <td className="py-1 pr-3">{row.email || '—'}</td>
                          <td className="py-1">{row.phone || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={handleConfirmSync}
                    disabled={isUploading || preview.totalRows === 0}
                    className="gap-1.5"
                    data-testid="contacts-sync-btn"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Matching contacts...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        Sync & Find Friends
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Matched Friends Section */}
        {uploadResult && (
          <Card data-testid="contacts-matched-section">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" />
                    {uploadResult.matched.length}{' '}
                    {uploadResult.matched.length === 1 ? 'friend' : 'friends'} found on Nebron
                  </CardTitle>
                  <CardDescription>
                    Parsed {uploadResult.totalParsed} contacts from your CSV.
                  </CardDescription>
                </div>

                {uploadResult.matched.some((u) => !(followedIdsOverride[u.userId] ?? u.isFollowing)) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleFollowAll}
                    disabled={followingAll}
                    className="gap-1.5"
                    data-testid="follow-all-friends-btn"
                  >
                    {followingAll ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserCheck className="w-3.5 h-3.5" />
                    )}
                    Follow all
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {uploadResult.matched.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  None of these contacts have a matching Nebron account yet — invite them below!
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {uploadResult.matched.map((friend) => {
                    const isFollowing = followedIdsOverride[friend.userId] ?? friend.isFollowing;
                    return (
                      <div
                        key={friend.userId}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border bg-card"
                      >
                        <Link
                          href={`/${friend.username}`}
                          className="flex items-center gap-2.5 min-w-0 flex-1"
                        >
                          <Avatar className="w-10 h-10 shrink-0">
                            <AvatarImage src={friend.avatarUrl || undefined} alt={friend.username} />
                            <AvatarFallback>
                              {(friend.name || friend.username).slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 text-sm font-semibold truncate">
                              <span className="truncate">{friend.name || friend.username}</span>
                              <VerifiedBadge verified={friend.verified} size="sm" />
                            </div>
                            <p className="text-xs text-muted-foreground truncate">@{friend.username}</p>
                          </div>
                        </Link>
                        <FollowButton
                          userId={friend.userId}
                          initialIsFollowing={isFollowing}
                          size="sm"
                          onFollowChange={(nextFollowing) =>
                            setFollowedIdsOverride((prev) => ({
                              ...prev,
                              [friend.userId]: nextFollowing,
                            }))
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Invite Unmatched Contacts */}
        {uploadResult && uploadResult.unmatchedEmails.length > 0 && (
          <Card data-testid="contacts-invite-section">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Mail className="w-4 h-4 text-primary" />
                    Invite others ({uploadResult.unmatchedEmails.length})
                  </CardTitle>
                  <CardDescription>
                    Send an email invite link so your contacts can join and connect with you.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={inviteMutation.isPending}
                  onClick={() =>
                    inviteMutation.mutate(
                      uploadResult.unmatchedEmails.filter((e) => !knownInvitedEmails.has(e.toLowerCase())).slice(0, 100)
                    )
                  }
                >
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  Invite all
                </Button>
              </div>
            </CardHeader>
            <CardContent className="divide-y">
              {uploadResult.unmatchedEmails.map((email) => {
                const alreadyInvited = knownInvitedEmails.has(email.toLowerCase());
                return (
                  <div key={email} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-sm truncate">{email}</span>
                    {alreadyInvited ? (
                      <Badge variant="secondary" className="gap-1 text-xs shrink-0">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Invited
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={inviteMutation.isPending}
                        onClick={() => inviteMutation.mutate([email])}
                      >
                        Invite
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Sent Invites History */}
        {sentInvites.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sent Invites ({sentInvites.length})</CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              {sentInvites.slice(0, 20).map((inv) => (
                <div key={inv.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{inv.email || inv.inviteCode}</p>
                    <p className="text-xs text-muted-foreground">
                      Sent {formatDistanceToNow(new Date(inv.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                  <Badge variant={inv.status === 'accepted' ? 'default' : 'secondary'}>
                    {inv.status}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
