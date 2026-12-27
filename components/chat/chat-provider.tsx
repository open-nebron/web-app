'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { useChatStore } from '@/lib/chat-store';
import { useAuthStore } from '@/lib/auth-store';
import { useConversationEvents } from '@/hooks/use-conversations';

interface ChatContextType {
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  currentUserId: string | null;
}

const ChatContext = createContext<ChatContextType | null>(null);

export function ChatProvider({
  children,
  activeConversationId: initialActiveId = null,
}: {
  children: React.ReactNode;
  activeConversationId?: string | null;
}) {
  const currentUserId = useAuthStore((s) => s.user?.userId || null);
  useConversationEvents();
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const setActiveConversation = useChatStore((s) => s.setActiveConversation);

  useEffect(() => {
    if (initialActiveId !== undefined) {
      setActiveConversation(initialActiveId);
    }
  }, [initialActiveId, setActiveConversation]);

  const value = React.useMemo(() => ({
    activeConversationId,
    setActiveConversationId: setActiveConversation,
    currentUserId,
  }), [activeConversationId, setActiveConversation, currentUserId]);

  return (
    <ChatContext.Provider value={value}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextType {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return ctx;
}
