import { EmptyChatState } from '@/components/chat/empty-state';

export default function ChatPage() {
  return (
    <div className="hidden md:flex flex-1 h-full">
      <EmptyChatState
        title="Select a conversation"
        description="Choose a conversation from the list to start messaging, or create a new chat."
      />
    </div>
  );
}
