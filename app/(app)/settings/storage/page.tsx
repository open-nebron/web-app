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
  limitBytes: number;
  totalUsedBytes: number;
  remainingBytes: number;
  breakdown: {
    driveBytes: number;
    nebronBytes: number;
    otherBytes: number;
  };
  planName?: string;
}

function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  if (bytes >= gb) {
    return `${(bytes / gb).toFixed(1)} GB`;
  }
  if (bytes < mb) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${Math.round(bytes / mb)} MB`;
}

export default function StorageSettingsPage() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['media-quota'],
    queryFn: () => apiFetch<QuotaSubscription>('/api/chat/media/quota'),
    staleTime: 30_000,
  });

  const limitBytes = Math.max(1, data?.limitBytes ?? 5 * 1024 * 1024 * 1024);
  const driveBytes = Math.max(0, data?.breakdown?.driveBytes ?? 0);
  const nebronBytes = Math.max(0, data?.breakdown?.nebronBytes ?? 0);
  const totalUsedBytes = Math.max(0, data?.totalUsedBytes ?? (driveBytes + nebronBytes));
  const remainingBytes = Math.max(0, data?.remainingBytes ?? (limitBytes - totalUsedBytes));

  const drivePct = Math.min(100, (driveBytes / limitBytes) * 100);
  const nebronPct = Math.min(100 - drivePct, (nebronBytes / limitBytes) * 100);
  const totalPct = Math.min(100, (totalUsedBytes / limitBytes) * 100);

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
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4" data-testid="storage-syncing">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Syncing storage...</span>
            </div>
          ) : isError ? (
            <div className="text-sm text-destructive py-2">
              Could not load storage quota right now.
            </div>
          ) : (
            <>
              {/* Unified stacked progress bar: Gray = Drive Files, Blue = Nebron Chats */}
              <div
                className="h-3 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden flex"
                role="progressbar"
                aria-valuenow={Math.round(totalPct)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {drivePct > 0 && (
                  <div
                    className="h-full bg-[#71717a] transition-all duration-300"
                    style={{ width: `${drivePct}%` }}
                  />
                )}
                {nebronPct > 0 && (
                  <div
                    className="h-full bg-[#3b82f6] transition-all duration-300"
                    style={{ width: `${nebronPct}%` }}
                  />
                )}
              </div>

              <p className="text-sm font-medium text-foreground" data-testid="storage-quota-summary">
                Used: {formatStorageBytes(totalUsedBytes)} of {formatStorageBytes(limitBytes)}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#71717a] inline-block" />
                  Drive Files: {formatStorageBytes(driveBytes)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6] inline-block" />
                  Nebron Chats: {formatStorageBytes(nebronBytes)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700 inline-block" />
                  Free: {formatStorageBytes(remainingBytes)}
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </SettingsSection>
  );
}
