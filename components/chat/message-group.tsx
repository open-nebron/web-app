'use client';

import React from 'react';
import type { ChatMessage } from '@/lib/chat-types';
import { cn } from '@/lib/utils';
import { MessageRow } from './message-row';

interface MessageGroupProps {
  messages: ChatMessage[];
  isSelf: boolean;
  layout?: 'bubble' | 'channel';
  isGroupChat?: boolean;
  canDeleteAny?: boolean;
  hideReadReceipts?: boolean;
  nicknameMap?: Record<string, string>;
  customEmojis?: Record<string, string>;
  spaceId?: string | null;
  canPin?: boolean;
  onPinToggle?: (message: ChatMessage) => void;
  canOpenThread?: boolean;
  onOpenThread?: (message: ChatMessage) => void;
  isEncrypted?: boolean;
  searchQuery?: string;
  onRetry?: (message: ChatMessage) => void;
  onDelete?: (messageId: string) => Promise<void> | void;
}

export const MessageGroup = React.memo(function MessageGroup({
  messages,
  isSelf,
  layout = 'bubble',
  isGroupChat = false,
  canDeleteAny = false,
  hideReadReceipts = false,
  nicknameMap,
  customEmojis,
  spaceId,
  canPin = false,
  onPinToggle,
  canOpenThread = false,
  onOpenThread,
  isEncrypted = false,
  searchQuery,
  onRetry,
  onDelete,
}: MessageGroupProps) {
  if (messages.length === 0) return null;

  const isChannel = layout === 'channel';
  const isSystemGroup = messages[0]?.kind === 'system';

  return (
    <div
      className={cn(
        isChannel
          ? isSystemGroup
            ? 'my-0'
            : 'mt-2 first:mt-0'
          : 'space-y-0.5 my-1.5'
      )}
    >
      {messages.map((message, index) => {
        const isConsecutive = index > 0;
        // In channel layout: avatar & sender header go on the first message of a group.
        // In bubble layout: sender name on first message (peer group), avatar on last message.
        const showSenderName = isChannel
          ? index === 0
          : isGroupChat && !isSelf && index === 0;
        const showAvatar = isChannel ? index === 0 : index === messages.length - 1;

        return (
          <MessageRow
            key={message.id || message.clientId || index}
            message={message}
            isSelf={isSelf}
            layout={layout}
            isConsecutive={isConsecutive}
            showAvatar={showAvatar}
            showSenderName={showSenderName}
            canDeleteAny={canDeleteAny}
            hideReadReceipts={hideReadReceipts}
            nicknameMap={nicknameMap}
            customEmojis={customEmojis}
            spaceId={spaceId}
            canPin={canPin}
            onPinToggle={onPinToggle}
            canOpenThread={canOpenThread}
            onOpenThread={onOpenThread}
            isEncrypted={isEncrypted}
            searchQuery={searchQuery}
            onRetry={onRetry}
            onDelete={onDelete}
          />
        );
      })}
    </div>
  );
}, (previous, next) => {
  const keys = Object.keys(previous) as (keyof MessageGroupProps)[];
  return keys.length === Object.keys(next).length &&
    keys.every(key => key === 'messages'
      ? previous.messages.length === next.messages.length &&
        previous.messages.every((message, index) => message === next.messages[index])
      : Object.is(previous[key], next[key]));
});
