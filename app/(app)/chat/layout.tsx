'use client';

import type { ReactNode } from 'react';
import { useParams, useSelectedLayoutSegment } from 'next/navigation';
import { ConversationList } from '@/components/chat/conversation-list';
import { useDesktop } from '@/hooks/use-desktop';
import { getDesktopWorkspaceHeightClass, useSpacesStore } from '@/lib/spaces-store';
import { cn } from '@/lib/utils';

export default function ChatLayout({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const { conversationId } = useParams<{ conversationId?: string }>();
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const desktop = useDesktop();

  // Mentions and requests have standalone layouts.
  if (segment && !conversationId) return children;

  return (
    <div
      className={cn(
        'flex h-[calc(100dvh-3.5rem)] w-full overflow-hidden bg-background',
        getDesktopWorkspaceHeightClass(dockEdge, 'dvh')
      )}
    >
      {(desktop || !conversationId) && (
        <div className={cn('w-full md:w-80 lg:w-96 shrink-0 h-full', conversationId && 'border-r')}>
          <ConversationList activeId={conversationId} />
        </div>
      )}
      {children}
    </div>
  );
}
