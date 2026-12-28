import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { normalizeStorageUrl } from '@/lib/utils';
import { Video, AudioLines } from 'lucide-react';

export function CallIdentity({ name, user, video, status, time, ringing }: {
  name: string;
  user?: { avatarUrl?: string | null; username?: string | null } | null;
  video: boolean;
  status: string;
  time: string;
  ringing?: boolean;
}) {
  const Icon = video ? Video : AudioLines;
  return (
    <div className="relative flex w-full flex-col items-center rounded-2xl bg-neutral-900 px-4 py-6 text-white">
      <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs">
        <Icon className="size-4" />{status}
        <span className="text-neutral-400 tabular-nums">{time}</span>
      </div>
      <div className="relative my-8">
        {ringing && <div className="absolute -inset-3 rounded-full bg-white/10 motion-safe:animate-pulse" />}
        <Avatar className="size-24 ring-2 ring-white/25 ring-offset-4 ring-offset-neutral-900">
          <AvatarImage src={normalizeStorageUrl(user?.avatarUrl) || undefined} />
          <AvatarFallback className="bg-neutral-800 text-3xl">{name[0]?.toUpperCase()}</AvatarFallback>
        </Avatar>
      </div>
      <h3 className="max-w-full truncate text-xl font-semibold tracking-tight">{name}</h3>
      {user?.username && <p className="max-w-full truncate text-sm text-neutral-400">@{user.username}</p>}
    </div>
  );
}
