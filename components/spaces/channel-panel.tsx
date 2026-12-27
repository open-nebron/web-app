'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface ChannelPanelProps {
  kind: 'members' | 'threads' | 'pins';
  inline: boolean;
  onClose: () => void;
  children: ReactNode;
}

const panels = {
  members: { title: 'Space members sidebar', testId: 'space-member-sidebar' },
  threads: { title: 'Channel threads', testId: 'channel-threads-panel' },
  pins: { title: 'Pinned messages', testId: 'pinned-messages-panel' },
};

export function ChannelPanel({ kind, inline, onClose, children }: ChannelPanelProps) {
  const { title, testId } = panels[kind];
  const members = kind === 'members';
  const spacing = members ? 'space-y-4' : 'space-y-2';
  if (inline) {
    return (
      <aside
        aria-label={title}
        data-testid={testId}
        className={`flex flex-col p-3 overflow-y-auto shrink-0 border-l border-border/60 bg-background ${spacing} ${members ? 'w-[232px] xl:w-64' : 'w-72'}`}
      >
        {children}
      </aside>
    );
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          data-testid={testId}
          className={`fixed inset-y-0 right-0 z-50 flex w-80 max-w-[92vw] flex-col overflow-y-auto border-l bg-background p-4 ${spacing}`}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          {members && (
            <Dialog.Close className="self-end p-1" aria-label="Close members">
              <X className="size-4" />
            </Dialog.Close>
          )}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
