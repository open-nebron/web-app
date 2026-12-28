import { CallUpdateGuard } from '@/components/call/call-update-guard';
import * as React from 'react';
import dynamic from 'next/dynamic';
import { AuthGuard } from '@/components/auth/auth-guard';
import { AppShell, VoiceSession } from '@/components/layout/app-shell';
import { WsProvider } from '@/components/chat/ws-provider';
import { ChatProvider } from '@/components/chat/chat-provider';
import { CallProvider } from '@/components/call/call-provider';

const SearchDialog = dynamic(
  () => import('@/components/chat/search-dialog').then((m) => m.SearchDialog),
  { ssr: false }
);
const KeyboardShortcutsDialog = dynamic(
  () =>
    import('@/components/layout/keyboard-shortcuts-dialog').then(
      (m) => m.KeyboardShortcutsDialog
    ),
  { ssr: false }
);

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-toast focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        Skip to content
      </a>
      <WsProvider>
        <CallProvider>
          <ChatProvider>
            <CallUpdateGuard />
            <VoiceSession />
            <AppShell>{children}</AppShell>
            <SearchDialog />
            <KeyboardShortcutsDialog />
          </ChatProvider>
        </CallProvider>
      </WsProvider>
    </AuthGuard>
  );
}
