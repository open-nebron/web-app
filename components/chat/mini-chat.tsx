'use client';

import { useState, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/lib/auth-store';
import { useMessages } from '@/hooks/use-messages';
import { useUser } from '@/hooks/use-user';
import { useOfflineDelivery, useSendMessage } from '@/hooks/use-send-message';
import { useChatDraft } from '@/hooks/use-chat-draft';
import type { Conversation } from '@/lib/chat-types';
import { useMini } from './thread-tools';

function Thread({ chat, offline, close }: { chat: Conversation; offline: boolean; close: () => void }) {
  const { messages } = useMessages(chat.id);
  const { data: peer } = useUser(chat.peerUserId);
  const { sendMessage } = useSendMessage(chat.id, {
    peerUserId: chat.peerUserId,
    conversationKind: chat.kind,
  });
  const user = useAuthStore((s) => s.user?.userId);
  const draft = useChatDraft(chat.id);
  const [text, setText] = useState(draft.read);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [messages.length]);
  return (
    <aside className="fixed bottom-20 right-3 z-50 flex h-[min(26rem,65dvh)] w-[min(22rem,94vw)] flex-col rounded-3xl border bg-background p-4 shadow-2xl">
      <div className="flex gap-3 text-sm font-semibold">
        <Link className="flex-1 truncate" href={'/chat/' + chat.id} onClick={close}>
          {chat.name || peer?.name || peer?.username || 'Messages'} ↗
        </Link>
        <button onClick={close} aria-label="Close mini chat">
          Close
        </button>
      </div>
      <div ref={ref} className="my-3 flex-1 overflow-auto space-y-2 text-sm">
        {messages.slice(-100).map((m) => (
          <div
            key={m.id}
            className={
              'w-fit max-w-[90%] rounded-xl p-2 break-words ' +
              (m.senderId === user ? 'ml-auto bg-foreground/10' : 'bg-foreground/5')
            }
          >
            {m.deleted ? 'Deleted' : m.body || 'Attachment'}
            {m.status === 'failed' && ' · Failed'}
          </div>
        ))}
        {!messages.length && offline && 'No cached messages'}
      </div>
      {offline && <p className="text-xs">Offline · Messages will send when connected</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void sendMessage(text);
          setText('');
          draft.clear();
        }}
      >
        <input
          aria-label="Mini message"
          placeholder="Message"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            draft.update(e.target.value);
          }}
          className="w-full rounded-xl bg-muted p-2 text-sm"
        />
        <button className="text-sm font-medium">Send</button>
      </form>
    </aside>
  );
}

export function MiniChat() {
  const { pending, retry } = useOfflineDelivery();
  const { thread, owner } = useMini();
  const user = useAuthStore((s) => s.user?.userId);
  const path = usePathname();
  const client = useQueryClient();
  const [offline, setOffline] = useState(false);
  const [picker, setPicker] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const close = () => useMini.setState({ thread: undefined, owner: undefined });
  if (owner && owner === user && thread && path !== '/chat/' + thread.id)
    return <Thread key={thread.id} chat={thread} offline={offline} close={close} />;
  if (!offline)
    return pending ? (
      <button
        className="fixed bottom-20 right-4 z-50 rounded-xl border bg-background p-3 text-sm"
        onClick={() => void retry()}
      >
        {pending} queued · Retry delivery
      </button>
    ) : null;
  const cached = client.getQueryData<Conversation[]>(['conversations', 'all']) ?? [];
  return (
    <div className="fixed bottom-20 right-4 z-50 max-h-[55vh] overflow-auto rounded-xl border bg-background p-3 text-sm">
      <button onClick={() => setPicker(!picker)}>
        Offline · Saved chats {pending > 0 && `· ${pending} queued`}
      </button>
      {picker &&
        cached.map(
          (c) =>
            Boolean(client.getQueryData(['messages', c.id])) && (
              <button
                key={c.id}
                className="block max-w-60 truncate p-2 hover:bg-muted"
                onClick={() => useMini.setState({ owner: user, thread: c })}
              >
                {c.name || c.peerProfile?.name || c.lastMessage?.body || 'Conversation'}
              </button>
            ),
        )}
    </div>
  );
}
