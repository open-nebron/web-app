'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { HardDrive, Loader2, RefreshCw } from 'lucide-react';
import { SettingsSection } from '@/components/settings/settings-section';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';

interface QuotaSubscription {
  storageSynced?: boolean;
  usedBytes: number;
  limitBytes: number;
  nebronChatBytes?: number;
  driveFilesBytes?: number;
  planName?: string;
}

function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0MB';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  if (bytes >= gb) {
    const val = bytes / gb;
    return `${Number.isInteger(val) ? val : val.toFixed(1)}GB`;
  }
  const valMb = bytes / mb;
  if (valMb < 1) {
    return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  }
  return `${Math.round(valMb)}MB`;
}

export default function StorageSettingsPage() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['media-quota'],
    queryFn: () => apiFetch<QuotaSubscription>('/api/chat/media/quota'),
    staleTime: 30_000,
  });

  const usedBytes = data?.usedBytes ?? 0;
  const limitBytes = Math.max(1, data?.limitBytes ?? 5 * 1024 * 1024 * 1024);
  const nebronChatBytes = Math.min(usedBytes, data?.nebronChatBytes ?? 0);
  const otherUsedBytes = Math.max(0, usedBytes - nebronChatBytes);

  const chatPct = Math.min(100, (nebronChatBytes / limitBytes) * 100);
  const otherPct = Math.min(100 - chatPct, (otherUsedBytes / limitBytes) * 100);
  const totalPct = Math.min(100, (usedBytes / limitBytes) * 100);

  return (
    <SettingsSection
      title="Storage & Quota"
      description="View your shared Zenuxs cloud storage quota and Nebron chat media usage."
    >
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-primary" />
              Cloud Storage Usage
            </CardTitle>
            <CardDescription className="mt-1">
              {data?.planName ? `${data.planName} Plan` : 'Shared storage ledger across your account'}
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading storage quota...</span>
            </div>
          ) : data?.storageSynced === false ? (
            <div className="text-sm text-muted-foreground py-2" data-testid="storage-syncing">
              Storage syncing... Please log out and log in again to initialize your cloud quota.
            </div>
          ) : isError ? (
            <div className="text-sm text-destructive py-2">
              Could not load storage quota right now.
            </div>
          ) : (
            <>
              {/* Zenuxs Drive-style segmented progress bar */}
              <div
                className="h-3 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden flex"
                role="progressbar"
                aria-valuenow={Math.round(totalPct)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {chatPct > 0 && (
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${chatPct}%` }}
                  />
                )}
                {otherPct > 0 && (
                  <div
                    className="h-full bg-sky-500 transition-all duration-300"
                    style={{ width: `${otherPct}%` }}
                  />
                )}
              </div>

              <p className="text-sm font-medium text-foreground" data-testid="storage-quota-summary">
                Used: {formatStorageBytes(usedBytes)} of {formatStorageBytes(limitBytes)}. (Nebron Chats: {formatStorageBytes(nebronChatBytes)})
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary inline-block" />
                  Nebron Chats ({formatStorageBytes(nebronChatBytes)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
                  Other Account Storage ({formatStorageBytes(otherUsedBytes)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700 inline-block" />
                  Free ({formatStorageBytes(Math.max(0, limitBytes - usedBytes))})
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </SettingsSection>
  );
}
