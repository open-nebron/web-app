'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { spaceDetailOptions } from '@/hooks/useSpaces';
import { firstSpaceChannel, type SpaceDetailResponse } from '@/lib/spaces-api';
import { prefetchMessages } from '@/lib/message-prefetch';

type SpaceLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'prefetch'> & { spaceId: string };

export function SpaceLink({ spaceId, onClick, ...props }: SpaceLinkProps) {
  const client = useQueryClient();
  const router = useRouter();
  const href = `/spaces/${spaceId}`;
  const options = spaceDetailOptions(spaceId);

  async function warm() {
    try {
      const detail = await client.fetchQuery(options);
      const channel = firstSpaceChannel(detail);
      router.prefetch(channel ? `${href}/channels/${channel.id}` : href);
    } catch {
      // The space index handles access requests and unavailable spaces.
    }
  }

  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onMouseEnter={warm}
      onFocus={warm}
      onTouchStart={warm}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.altKey || event.shiftKey || event.currentTarget.target === '_blank') return;

        const cached = client.getQueryState<SpaceDetailResponse>(options.queryKey);
        if (!cached?.data || cached.isInvalidated || cached.status !== 'success' ||
            Date.now() - cached.dataUpdatedAt >= options.staleTime) return;

        const channel = firstSpaceChannel(cached.data);
        if (!channel) return;
        event.preventDefault();
        if (channel.conversationId && (channel.kind === 'text' || channel.kind === 'announcement')) {
          prefetchMessages(client, channel.conversationId);
        }
        router.push(`${href}/channels/${channel.id}`);
      }}
    />
  );
}
