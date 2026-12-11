'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Check,
  ExternalLink,
  FileAudio,
  FileText,
  Film,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { SettingsSection } from '@/components/settings/settings-section';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiFetch } from '@/lib/api';
import { evictCachedMedia, getCachedMediaObjectUrl } from '@/lib/chat-media';
import { toast } from '@/components/ui/use-toast';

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

type MediaFilterType = 'all' | 'image' | 'video' | 'audio' | 'document';
type MediaSortType = 'size' | 'newest' | 'oldest';
type StorageTab = 'media' | 'drive' | 'overview';

interface MediaLibraryItem {
  fileKey: string;
  fileSize: number;
  mimeType: string;
  mediaType: 'image' | 'video' | 'audio' | 'document';
  conversationId: string;
  conversationName: string;
  messageId: string;
  createdAt: string;
}

interface MediaLibraryResponse {
  items: MediaLibraryItem[];
  totalCount: number;
  totalSize: number;
  limit: number;
  offset: number;
  stats: {
    dailyUsage: Array<{ date: string; bytes: number }>;
    topChats: Array<{
      conversationId: string;
      conversationName: string;
      totalBytes: number;
      count: number;
    }>;
  };
}

interface ZenuxsDriveFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  updatedAt: string | null;
}

interface ZenuxsDriveResponse {
  files: ZenuxsDriveFile[];
  connected: boolean;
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

function extractFilename(fileKey: string): string {
  const parts = fileKey.split('/');
  return parts[parts.length - 1] || fileKey;
}

function MediaThumbnail({ item }: { item: MediaLibraryItem }) {
  const [thumbUrl, setThumbUrl] = React.useState<string | null>(null);
  const canPreview =
    (item.mediaType === 'image' || item.mediaType === 'video') &&
    !item.fileKey.endsWith('.enc');

  React.useEffect(() => {
    if (!canPreview) return;
    let active = true;
    getCachedMediaObjectUrl({ fileKey: item.fileKey, mimeType: item.mimeType })
      .then((url) => {
        if (active) setThumbUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canPreview, item.fileKey, item.mimeType]);

  if (thumbUrl && item.mediaType === 'image') {
    return (
      <img
        src={thumbUrl}
        alt={extractFilename(item.fileKey)}
        className="w-full h-full object-cover"
      />
    );
  }
  if (thumbUrl && item.mediaType === 'video') {
    return (
      <video
        src={thumbUrl}
        muted
        playsInline
        preload="metadata"
        className="w-full h-full object-cover"
      />
    );
  }

  const Icon =
    item.mediaType === 'image'
      ? ImageIcon
      : item.mediaType === 'video'
        ? Film
        : item.mediaType === 'audio'
          ? FileAudio
          : FileText;

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-muted/60 text-muted-foreground p-2">
      <Icon className="w-7 h-7 mb-1" />
      <span className="text-[10px] uppercase tracking-wider font-medium">
        {item.mediaType}
      </span>
    </div>
  );
}

const FILTER_CHIPS: Array<{ id: MediaFilterType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'document', label: 'Documents' },
];

export default function StorageSettingsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = React.useState<StorageTab>('media');
  const [mediaFilter, setMediaFilter] = React.useState<MediaFilterType>('all');
  const [mediaSort, setMediaSort] = React.useState<MediaSortType>('newest');
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(new Set());
  const [confirmItems, setConfirmItems] = React.useState<MediaLibraryItem[]>([]);
  const [isDeleting, setIsDeleting] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const {
    data: quotaData,
    isLoading: quotaLoading,
    isError: quotaError,
    refetch: refetchQuota,
    isFetching: quotaFetching,
  } = useQuery({
    queryKey: ['media-quota'],
    queryFn: () => apiFetch<QuotaSubscription>('/api/chat/media/quota'),
    staleTime: 30_000,
  });

  const {
    data: libraryData,
    isLoading: libraryLoading,
    refetch: refetchLibrary,
  } = useQuery({
    queryKey: ['media-library', mediaFilter, mediaSort, debouncedSearch],
    queryFn: () => {
      const params = new URLSearchParams({
        type: mediaFilter,
        sort: mediaSort,
        limit: '60',
        offset: '0',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      return apiFetch<MediaLibraryResponse>(`/api/chat/media/library?${params.toString()}`);
    },
    staleTime: 15_000,
  });

  const { data: driveData, isLoading: driveLoading } = useQuery({
    queryKey: ['media-zenuxs-drive'],
    queryFn: () => apiFetch<ZenuxsDriveResponse>('/api/chat/media/zenuxs-drive'),
    enabled: activeTab === 'drive',
    staleTime: 30_000,
  });

  const limitBytes = Math.max(1, quotaData?.limitBytes ?? 5 * 1024 * 1024 * 1024);
  const driveBytes = Math.max(0, quotaData?.breakdown?.driveBytes ?? 0);
  const nebronBytes = Math.max(0, quotaData?.breakdown?.nebronBytes ?? 0);
  const totalUsedBytes = Math.max(
    0,
    quotaData?.totalUsedBytes ?? driveBytes + nebronBytes
  );
  const remainingBytes = Math.max(
    0,
    quotaData?.remainingBytes ?? limitBytes - totalUsedBytes
  );

  const drivePct = Math.min(100, (driveBytes / limitBytes) * 100);
  const nebronPct = Math.min(100 - drivePct, (nebronBytes / limitBytes) * 100);
  const totalPct = Math.min(100, (totalUsedBytes / limitBytes) * 100);

  const items = libraryData?.items ?? [];
  const selectedList = items.filter((item) => selectedKeys.has(item.fileKey));
  const selectedTotalBytes = selectedList.reduce((sum, i) => sum + i.fileSize, 0);
  const pendingDeleteBytes = confirmItems.reduce((sum, i) => sum + i.fileSize, 0);

  const toggleSelect = (fileKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(fileKey)) {
        next.delete(fileKey);
      } else {
        next.add(fileKey);
      }
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    if (confirmItems.length === 0 || isDeleting) return;
    setIsDeleting(true);
    try {
      for (const item of confirmItems) {
        await apiFetch(
          `/api/chat/media/library/${encodeURIComponent(item.fileKey)}`,
          { method: 'DELETE' }
        );
        await evictCachedMedia(item.fileKey).catch(() => {});
      }
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        for (const item of confirmItems) next.delete(item.fileKey);
        return next;
      });
      setConfirmItems([]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['media-quota'] }),
        queryClient.invalidateQueries({ queryKey: ['media-library'] }),
      ]);
      toast({
        title: 'Media deleted',
        description: `Freed ${formatStorageBytes(pendingDeleteBytes)} from your storage quota.`,
      });
    } catch {
      toast({
        title: 'Delete failed',
        description: 'Could not delete the selected media. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const maxDailyBytes = Math.max(
    1,
    ...(libraryData?.stats?.dailyUsage?.map((d) => d.bytes) ?? [0])
  );

  return (
    <SettingsSection
      title="Storage & Quota"
      description="Manage your shared Zenuxs Drive and Nebron Media storage."
    >
      {/* Always-visible Header & Stacked Quota Bar */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-primary" />
              Cloud Storage Usage
            </CardTitle>
            <CardDescription className="mt-1">
              {quotaData?.planName
                ? `${quotaData.planName} Plan`
                : 'Shared storage ledger across your account'}
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void refetchQuota();
              void refetchLibrary();
            }}
            disabled={quotaFetching}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 mr-1.5 ${quotaFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {quotaLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading storage quota...</span>
            </div>
          ) : quotaData?.storageSynced === false ? (
            <div
              className="flex items-center gap-2 text-sm text-muted-foreground py-4"
              data-testid="storage-syncing"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Syncing storage...</span>
            </div>
          ) : quotaError ? (
            <div className="text-sm text-destructive py-2">
              Could not load storage quota right now.
            </div>
          ) : (
            <>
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

              <p
                className="text-sm font-medium text-foreground"
                data-testid="storage-quota-summary"
              >
                Used: {formatStorageBytes(totalUsedBytes)} of{' '}
                {formatStorageBytes(limitBytes)}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#71717a] inline-block" />
                  Drive Files: {formatStorageBytes(driveBytes)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6] inline-block" />
                  Nebron Media: {formatStorageBytes(nebronBytes)}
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

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2 mt-4">
        <Button
          variant={activeTab === 'media' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setActiveTab('media')}
        >
          Nebron Media
        </Button>
        <Button
          variant={activeTab === 'drive' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setActiveTab('drive')}
        >
          Zenuxs Drive
        </Button>
        <Button
          variant={activeTab === 'overview' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </Button>
      </div>

      {/* Tab 1: Nebron Media */}
      {activeTab === 'media' && (
        <Card className="mt-4">
          <CardHeader className="pb-3 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by chat or user..."
                  className="pl-9"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Sort media"
                  value={mediaSort}
                  onChange={(e) => setMediaSort(e.target.value as MediaSortType)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground"
                >
                  <option value="size">Largest First</option>
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                </select>

                <div className="inline-flex rounded-md border border-input overflow-hidden">
                  <Button
                    type="button"
                    variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                    size="sm"
                    className="rounded-none px-2.5"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                    size="sm"
                    className="rounded-none px-2.5"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                  >
                    <List className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {FILTER_CHIPS.map((chip) => (
                  <Button
                    key={chip.id}
                    type="button"
                    size="sm"
                    variant={mediaFilter === chip.id ? 'default' : 'outline'}
                    className="h-7 text-xs px-2.5"
                    onClick={() => setMediaFilter(chip.id)}
                  >
                    {chip.label}
                  </Button>
                ))}
              </div>

              {selectedList.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-7 text-xs"
                  onClick={() => setConfirmItems(selectedList)}
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                  Delete Selected ({formatStorageBytes(selectedTotalBytes)})
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent>
            {libraryLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading media library...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="text-center py-10 text-sm text-muted-foreground">
                No media files match your filter.
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {items.map((item) => {
                  const isSelected = selectedKeys.has(item.fileKey);
                  return (
                    <div
                      key={item.fileKey}
                      className={`group relative rounded-lg border overflow-hidden bg-card ${
                        isSelected ? 'ring-2 ring-primary border-primary' : 'border-border'
                      }`}
                    >
                      <div className="aspect-square relative overflow-hidden">
                        <MediaThumbnail item={item} />

                        <button
                          type="button"
                          onClick={() => toggleSelect(item.fileKey)}
                          aria-label="Select media"
                          className={`absolute top-2 left-2 w-5 h-5 rounded border flex items-center justify-center transition-opacity ${
                            isSelected
                              ? 'bg-primary border-primary text-primary-foreground opacity-100'
                              : 'bg-black/50 border-white/70 text-white opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmItems([item])}
                          aria-label="Delete media"
                          className="absolute top-2 right-2 w-7 h-7 rounded-md bg-black/60 text-white hover:bg-destructive flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="p-2 text-xs">
                        <div className="font-medium truncate text-foreground">
                          {item.conversationName}
                        </div>
                        <div className="text-muted-foreground flex items-center justify-between mt-0.5">
                          <span>{formatStorageBytes(item.fileSize)}</span>
                          <span>
                            {new Date(item.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {items.map((item) => {
                  const isSelected = selectedKeys.has(item.fileKey);
                  return (
                    <div
                      key={item.fileKey}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(item.fileKey)}
                          aria-label={`Select ${extractFilename(item.fileKey)}`}
                          className="h-4 w-4 rounded border-input"
                        />
                        <div className="min-w-0">
                          <div className="font-medium truncate text-foreground">
                            {extractFilename(item.fileKey)}
                          </div>
                          <div className="text-xs text-muted-foreground truncate">
                            {item.conversationName} ·{' '}
                            {new Date(item.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-medium text-muted-foreground">
                          {formatStorageBytes(item.fileSize)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                          onClick={() => setConfirmItems([item])}
                          aria-label="Delete media"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 2: Zenuxs Drive */}
      {activeTab === 'drive' && (
        <Card className="mt-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-primary" />
                Zenuxs Drive Files
              </CardTitle>
              <CardDescription className="mt-1">
                Read-only view of files occupying your Drive quota.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <a
                href="https://drive.zenuxs.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                Manage in Zenuxs Drive
                <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
              </a>
            </Button>
          </CardHeader>
          <CardContent>
            {driveLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading Zenuxs Drive files...</span>
              </div>
            ) : !driveData?.files?.length ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                No files found in Zenuxs Drive.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {driveData.files.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <div className="min-w-0 pr-4">
                      <div className="font-medium truncate text-foreground">
                        {file.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {file.mimeType}
                        {file.updatedAt
                          ? ` · ${new Date(file.updatedAt).toLocaleDateString()}`
                          : ''}
                      </div>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground shrink-0">
                      {formatStorageBytes(file.size)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 3: Overview / Stats */}
      {activeTab === 'overview' && (
        <div className="grid gap-4 mt-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" />
                Last 30 Days Upload Activity
              </CardTitle>
              <CardDescription>
                Daily Nebron media bytes added over the past 30 days.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!libraryData?.stats?.dailyUsage?.length ? (
                <div className="text-sm text-muted-foreground py-6 text-center">
                  No media uploads in the last 30 days.
                </div>
              ) : (
                <div className="flex items-end gap-1.5 h-36 pt-4">
                  {libraryData.stats.dailyUsage.map((day) => {
                    const heightPct = Math.max(
                      6,
                      Math.round((day.bytes / maxDailyBytes) * 100)
                    );
                    return (
                      <div
                        key={day.date}
                        className="flex-1 flex flex-col items-center justify-end h-full group"
                        title={`${day.date}: ${formatStorageBytes(day.bytes)}`}
                      >
                        <div
                          className="w-full rounded-t bg-[#3b82f6] transition-all"
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Top 5 Largest Chats
              </CardTitle>
              <CardDescription>
                Conversations using the most Nebron media storage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!libraryData?.stats?.topChats?.length ? (
                <div className="text-sm text-muted-foreground py-6 text-center">
                  No chat media usage recorded yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {libraryData.stats.topChats.map((chat) => (
                    <div
                      key={chat.conversationId}
                      className="flex items-center justify-between text-sm"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="font-medium truncate text-foreground">
                          {chat.conversationName}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {chat.count} {chat.count === 1 ? 'file' : 'files'}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-foreground shrink-0">
                        {formatStorageBytes(chat.totalBytes)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Deletion Confirmation Modal */}
      <Dialog
        open={confirmItems.length > 0}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setConfirmItems([]);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Media</DialogTitle>
            <DialogDescription>
              This will free up {formatStorageBytes(pendingDeleteBytes)}. It will be
              deleted from your R2 storage and removed from the chat. Proceed?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setConfirmItems([])}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
