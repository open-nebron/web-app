'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useConversations } from '@/hooks/use-conversations';
import { chatApi } from '@/lib/chat-api';
import { useChatStore } from '@/lib/chat-store';

export function NotificationInbox({ tab, close }: { tab: string; close: () => void }) {
  const { conversations, isLoading, isError } = useConversations();
  const count = useChatStore((s) => s.unreadMentionsCount);
  const mentions = useQuery({
    queryKey: ['notification-mentions', count],
    queryFn: () => chatApi.listMentions({ limit: 40, scope: 'all' }),
    gcTime: 30000,
  });
  const chats = conversations.filter((c) => c.unreadCount);
  const entries = (mentions.data?.data ?? []).filter((m) => !m.isRead);
  const row = 'block truncate px-4 py-3 text-sm hover:bg-muted';
  return (
    <>
      {tab !== 'Mentions' && (
        <>
          {chats.map((c) => (
            <Link key={c.id} className={row} href={'/chat/' + c.id} onClick={close}>
              <span className="float-right rounded-full bg-foreground px-2 text-background">
                {c.unreadCount}
              </span>
              {c.name || c.peerProfile?.name || c.peerProfile?.username || 'Conversation'}
            </Link>
          ))}
          {tab === 'Chat' && !chats.length && (
            <p className={row}>
              {isLoading ? 'Loading chats…' : isError ? 'Could not load chats' : 'No unread chats'}
            </p>
          )}
        </>
      )}
      {tab !== 'Chat' && (
        <>
          {entries.map((m) => (
            <Link
              key={m.messageId}
              className={row}
              href={
                m.spaceId
                  ? '/spaces/' +
                    m.spaceId +
                    '/channels/' +
                    (m.channelId || m.conversationId) +
                    '?messageId=' +
                    m.messageId
                  : '/chat/' + m.conversationId + '?messageId=' + m.messageId
              }
              onClick={close}
            >
              <strong>{m.sender.name || m.sender.username}</strong> ·{' '}
              {m.conversationPreview.name || 'Space mention'}
              <div className="truncate text-xs text-muted-foreground">{m.body}</div>
            </Link>
          ))}
          {tab === 'Mentions' && (
            <Link className={row} href="/chat/mentions" onClick={close}>
              {mentions.isError ? 'Could not sync · ' : ''}View Space mentions →
            </Link>
          )}
        </>
      )}
    </>
  );
}
