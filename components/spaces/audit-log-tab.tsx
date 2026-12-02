'use client';

import React, { useState } from 'react';
import { History, Loader2, Filter } from 'lucide-react';
import { useSpaceAuditLog } from '@/hooks/useSpaces';
import { spacesApi, type SpaceAuditLogEntry } from '@/lib/spaces-api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { normalizeStorageUrl } from '@/lib/utils';

const AUDIT_ACTIONS = [
  'all',
  'member_joined',
  'member_left',
  'member_kicked',
  'member_banned',
  'member_unbanned',
  'role_created',
  'role_updated',
  'role_deleted',
  'member_role_added',
  'member_role_removed',
  'bulk_roles_updated',
  'channel_created',
  'channel_updated',
  'channel_deleted',
  'channel_permissions_updated',
  'invite_created',
  'invite_revoked',
  'space_updated',
  'welcome_screen_updated',
  'afk_config_updated',
  'emoji_created',
  'emoji_deleted',
  'join_request_approved',
  'join_request_rejected',
];

export function AuditLogTab({
  spaceId,
  canManageSpace,
}: {
  spaceId: string;
  canManageSpace: boolean;
}) {
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [actorInput, setActorInput] = useState<string>('');
  const [extraPages, setExtraPages] = useState<SpaceAuditLogEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const { data, isLoading } = useSpaceAuditLog(
    spaceId,
    {
      action: actionFilter !== 'all' ? actionFilter : undefined,
      actorId: actorInput.trim() || undefined,
    },
    canManageSpace
  );

  if (!canManageSpace) {
    return (
      <p className="text-sm text-muted-foreground">
        Requires Manage Space permission to view the audit log.
      </p>
    );
  }

  const entries = [...(data?.data || []), ...extraPages];
  const activeNextCursor = cursor ?? data?.nextCursor ?? null;
  const hasMore = cursor !== null ? Boolean(cursor) : Boolean(data?.hasMore);

  const handleLoadMore = async () => {
    if (!activeNextCursor) return;
    setLoadingMore(true);
    try {
      const next = await spacesApi.getAuditLog(spaceId, {
        limit: 50,
        before: activeNextCursor,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        actorId: actorInput.trim() || undefined,
      });
      setExtraPages((prev) => [...prev, ...(next.data || [])]);
      setCursor(next.nextCursor || '');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-base flex items-center gap-1.5">
            <History className="w-4 h-4 text-primary" /> Audit Log (90d retention)
          </h3>
          <p className="text-xs text-muted-foreground">
            Track moderation, channel, role, invite, emoji, and space configuration changes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-44">
            <Filter className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={actorInput}
              onChange={(e) => {
                setActorInput(e.target.value);
                setExtraPages([]);
                setCursor(null);
              }}
              placeholder="Actor ID..."
              className="pl-8 h-9 text-xs"
            />
          </div>

          <Select
            value={actionFilter}
            onValueChange={(v) => {
              setActionFilter(v);
              setExtraPages([]);
              setCursor(null);
            }}
          >
            <SelectTrigger className="w-48 h-9 text-xs" data-testid="audit-action-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUDIT_ACTIONS.map((a) => (
                <SelectItem key={a} value={a}>
                  {a === 'all' ? 'All Actions' : a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading audit events...
        </div>
      ) : entries.length === 0 ? (
        <p className="text-sm text-muted-foreground py-6">No matching audit log entries.</p>
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="py-2.5 px-3 font-medium">Actor</th>
                  <th className="py-2.5 px-3 font-medium">Action</th>
                  <th className="py-2.5 px-3 font-medium">Target</th>
                  <th className="py-2.5 px-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {entries.map((entry) => {
                  const actorName =
                    entry.actor.name || entry.actor.username || entry.actor.userId.slice(0, 8);
                  return (
                    <tr key={entry.id} data-testid={`audit-row-${entry.action}`}>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <Avatar className="w-6 h-6 border">
                            {entry.actor.avatarUrl && (
                              <AvatarImage
                                src={normalizeStorageUrl(entry.actor.avatarUrl)}
                                alt={actorName}
                              />
                            )}
                            <AvatarFallback className="text-[10px]">
                              {(actorName[0] || 'U').toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium truncate max-w-[140px]">{actorName}</span>
                          <VerifiedBadge verified={entry.actor.verified} size="sm" />
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {entry.action}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-muted-foreground">
                        {entry.target}
                        {entry.targetId ? ` (${entry.targetId.slice(0, 12)})` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loadingMore}
            onClick={handleLoadMore}
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Load Older Entries
          </Button>
        </div>
      )}
    </div>
  );
}
