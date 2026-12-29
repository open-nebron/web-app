'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import * as Menu from '@radix-ui/react-context-menu';
import { BellOff, ChevronRight, Copy, Eye, EyeOff, Link2, Settings, Share2 } from 'lucide-react';
import { create } from 'zustand';
import { useAuthStore } from '@/lib/auth-store';
import type { MuteDuration, SpaceChannel } from '@/lib/spaces-api';
import { toast } from '@/components/ui/use-toast';
import { MUTE_DURATION_OPTIONS } from './mute-duration-popover';

const ShareDialog = dynamic(() => import('@/components/social/ShareDialog').then(m => m.ShareDialog));

const useHidden = create<{ lists: Record<string, string[]> }>(() => ({ lists: {} }));
const empty: string[] = [];

export function useHiddenChannels(spaceId: string) {
  const user = useAuthStore((s) => s.user?.userId);
  const key = `nebron:hidden:${user}:${spaceId}`;
  const saved = useHidden((s) => s.lists[key]);
  const hidden = useMemo<string[]>(() => {
    if (saved) return saved;
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value : empty;
    } catch { return empty; }
  }, [key, saved]);
  function toggle(id: string) {
    const next = hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
    useHidden.setState(({ lists }) => ({ lists: { ...lists, [key]: next } }));
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Session only */ }
  }
  return { hidden, toggle };
}

const panel = 'z-[90] w-52 rounded-xl border bg-popover text-popover-foreground p-1.5 shadow-xl';
const item = 'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-accent data-[state=open]:bg-accent [&>svg]:size-4';

export function ChannelMenu({ channel, edit, mute, isMuted, children }: {
  channel: SpaceChannel;
  edit?: () => void;
  mute?: (duration: MuteDuration) => void;
  isMuted: boolean;
  children: React.ReactNode;
}) {
  const { hidden, toggle } = useHiddenChannels(channel.spaceId);
  const isHidden = hidden.includes(channel.id);
  const url = () => new URL(`/spaces/${channel.spaceId}/channels/${channel.id}`, location.origin).href;
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: label + ' copied' });
    } catch { toast({ title: 'Clipboard unavailable', variant: 'destructive' }); }
  }
  const [sharing, setSharing] = useState(false);

  return (
    <>
    <Menu.Root>
      <Menu.Trigger asChild>{children}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className={panel} collisionPadding={8}>
          {mute && (
            <Menu.Sub>
              <Menu.SubTrigger className={item}>
                <BellOff />{isMuted ? 'Muted' : 'Mute'}<ChevronRight className="ml-auto" />
              </Menu.SubTrigger>
              <Menu.Portal>
                <Menu.SubContent className={panel} sideOffset={3} collisionPadding={8}>
                  {MUTE_DURATION_OPTIONS.map(({ label, duration }) => (
                    <Menu.Item key={label} className={item} onSelect={() => mute(duration)}>{label}</Menu.Item>
                  ))}
                  <Menu.Item className={item} onSelect={() => mute(null)}>Unmute channel</Menu.Item>
                </Menu.SubContent>
              </Menu.Portal>
            </Menu.Sub>
          )}
          <Menu.Item className={item} onSelect={() => setSharing(true)}><Share2 />Share channel</Menu.Item>
          <Menu.Item className={item} onSelect={() => copy(url(), 'Channel link')}><Link2 />Copy channel link</Menu.Item>
          <Menu.Item className={item} onSelect={() => toggle(channel.id)}>
            {isHidden ? <Eye /> : <EyeOff />}{isHidden ? 'Show channel' : 'Hide channel'}
          </Menu.Item>
          {edit && <Menu.Item className={item} onSelect={edit}><Settings />Edit channel</Menu.Item>}
          <Menu.Separator className="my-1 h-px bg-border" />
          <Menu.Item className={item} onSelect={() => copy(channel.id, 'Channel ID')}><Copy />Copy ID</Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
    {sharing && (
      <ShareDialog
        contentType="channel"
        contentId={channel.id}
        parentId={channel.spaceId}
        title={channel.name}
        open
        onOpenChange={setSharing}
      />
    )}
    </>
  );
}
