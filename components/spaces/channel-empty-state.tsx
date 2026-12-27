import { PenLine, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ChannelEmptyStateProps {
  name: string;
  canSend: boolean;
  announcement: boolean;
  onInvite?: () => void;
}

export function ChannelEmptyState({ name, canSend, announcement, onInvite }: ChannelEmptyStateProps) {
  return (
    <section
      data-testid="channel-welcome-header"
      className="flex flex-col items-center text-center px-4 py-6"
    >
      <svg viewBox="0 0 320 156" aria-hidden="true" className="w-64 sm:w-80 max-w-full text-foreground">
        <defs>
          <radialGradient id="channel-glow">
            <stop stopColor="currentColor" stopOpacity=".09" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="160" cy="78" rx="146" ry="78" fill="url(#channel-glow)" />
        <g transform="rotate(-14 160 78)" fill="none" stroke="currentColor">
          {[0, 1, 2, 3].map((i) => (
            <ellipse key={i} cx="160" cy="78" rx={83 + i * 20} ry={32 + i * 7} opacity={0.24 - i * 0.05} />
          ))}
        </g>
        <g fill="currentColor">
          <path d="M68 52q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9M246 87q0 7 7 7-7 0-7 7 0-7-7-7 7 0 7-7"/>
          <circle cx="94" cy="117" r="2" />
          <circle cx="224" cy="30" r="2.5" />
          <path className="fill-background" stroke="currentColor" strokeWidth="2" d="M170 66h20a14 14 0 0 1 14 14v27l-12-7h-22a14 14 0 0 1-14-14v-6a14 14 0 0 1 14-14Z"/>
          <path className="stroke-background" strokeWidth="4" d="M134 45h28a17 17 0 0 1 17 17v10a17 17 0 0 1-17 17h-26l-19 11V62a17 17 0 0 1 17-17Z"/>
          {[137, 148, 159].map((x) => <circle key={x} cx={x} cy="67" r="3" className="fill-background" />)}
        </g>
      </svg>
      <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight max-w-full break-words">
        {canSend ? 'Start the conversation' : announcement ? 'No announcements yet' : 'No messages yet'}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm break-words">
        {canSend ? 'Send the first message in ' : 'New posts will appear here in '}
        <span className="text-foreground font-medium">{name}</span>.
      </p>
      {(canSend || onInvite) && (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {canSend && (
            <Button
              className="rounded-full gap-2 px-5"
              onClick={() => document.getElementById('channel-composer')?.focus()}
            >
              <PenLine className="size-4" /> Write a message
            </Button>
          )}
          {onInvite && (
            <Button variant="outline" className="rounded-full gap-2 px-5" onClick={onInvite}>
              <UserPlus className="size-4" /> Invite
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
