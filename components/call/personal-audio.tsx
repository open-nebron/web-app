'use client';

import { createPortal } from 'react-dom';
import { VideoTrack } from '@livekit/components-react';
import { useVideoSlot } from './floating-call';
import { RoomSettings } from './room-settings';
import type { Room } from 'livekit-client';
import { persist } from 'zustand/middleware';
import { useMaybeRoomContext, AudioTrack, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { create } from 'zustand';
import { useAuthStore } from '@/lib/auth-store';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

type Mix = { share: number; volume: number; muted: boolean; muteShare: boolean };
const defaults: Mix = { share: 100, volume: 100, muted: false, muteShare: false };
// Keep preferences local to this listener across room changes within this tab.
const useMix = create<Record<string, Mix>>()(
  persist(() => ({}) as Record<string, Mix>, { name: 'nebron:listener-v1' }),
);

export function PersonalAudio({ muted, space }: { muted: boolean; space?: boolean }) {
  const target = useVideoSlot((s) => (space ? s.space : s.call));
  const listener = useAuthStore((s) => s.user?.userId);
  const mix = useMix();
  const master = mix[listener ?? 'guest'] ?? defaults;
  const tracks = useTracks(
    [Track.Source.Microphone, Track.Source.ScreenShareAudio, Track.Source.Unknown],
    { updateOnlyOn: [], onlySubscribed: true },
  );
  return (
    <div hidden>
      {target && <Preview target={target} />}
      {tracks.map((ref) => {
        if (ref.participant.isLocal || ref.publication.kind !== Track.Kind.Audio) return null;
        const prefs = mix[`${listener}:${ref.participant.identity}`] ?? defaults;
        const sharing = ref.source === Track.Source.ScreenShareAudio;
        const level = sharing ? master.share * prefs.share : master.volume * prefs.volume;
        const silent =
          muted ||
          master.muted ||
          prefs.muted ||
          ((prefs.muteShare || master.muteShare) && ref.source === Track.Source.ScreenShareAudio);
        return (
          <AudioTrack
            key={ref.publication.trackSid}
            trackRef={ref}
            muted={silent}
            volume={silent ? 0 : level / 10_000}
          />
        );
      })}
    </div>
  );
}

export function ListenerControls({
  identity,
  name,
  menu,
  room,
}: {
  room?: Room | null;
  identity?: string;
  name?: string;
  menu?: boolean;
}) {
  const listener = useAuthStore((s) => s.user?.userId);
  const context = useMaybeRoomContext();
  const active = room ?? context;
  const key = identity ? `${listener}:${identity}` : (listener ?? 'guest');
  const label = identity ? `Audio for ${name}` : 'Audio settings';
  const prefs = useMix((s) => s[key] ?? defaults);
  const update = (change: Partial<Mix>) => useMix.setState({ [key]: { ...prefs, ...change } });
  const silent = prefs.muted || !prefs.volume;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className={
            menu
              ? 'w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent text-xs font-medium'
              : identity
                ? 'grid size-8 place-items-center rounded-full bg-black/70 text-white hover:bg-neutral-700'
                : 'grid size-11 place-items-center rounded-full border bg-background hover:bg-accent'
          }
        >
          {menu ? (
            'Personal audio'
          ) : !identity ? (
            <SlidersHorizontal className="size-5" />
          ) : silent ? (
            <VolumeX className="size-4 text-rose-400" />
          ) : (
            <Volume2 className="size-4" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="z-[110] max-h-[80dvh] overflow-y-auto w-72 space-y-3 rounded-2xl text-sm"
        collisionPadding={8}
      >
        <div>
          <p className="truncate font-semibold">{name || label}</p>
          <p className="text-xs text-muted-foreground">Only changes what you hear</p>
        </div>
        <label className="block">
          Volume <span className="float-right tabular-nums">{prefs.volume}%</span>
          <input
            type="range"
            min={0}
            max={100}
            value={prefs.volume}
            className="mt-2 w-full accent-foreground"
            onChange={(e) => update({ volume: e.target.valueAsNumber, muted: false })}
          />
        </label>
        <label className="block">
          Screen audio <span className="float-right">{prefs.share}%</span>
          <input
            type="range"
            min={0}
            max={100}
            value={prefs.share}
            className="mt-2 w-full accent-foreground"
            onChange={(e) => update({ share: e.target.valueAsNumber, muteShare: false })}
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={prefs.muted}
            onChange={(e) => update({ muted: e.target.checked })}
          />{' '}
          {identity ? 'Mute for me' : 'Mute all audio'}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={prefs.muteShare}
            onChange={(e) => update({ muteShare: e.target.checked })}
          />
          Mute screen audio
        </label>
        {!identity && active && <RoomSettings room={active} />}
      </PopoverContent>
    </Popover>
  );
}

function Preview({ target }: { target: HTMLDivElement }) {
  const videos = useTracks([Track.Source.ScreenShare, Track.Source.Camera], { onlySubscribed: true });
  const available = videos.filter((t) => t.publication.track && !t.publication.isMuted);
  const chosen =
    available.find((t) => !t.participant.isLocal && t.source === Track.Source.ScreenShare) ??
    available.find((t) => !t.participant.isLocal) ??
    available.find((t) => t.source === Track.Source.Camera);
  return chosen
    ? createPortal(
        <VideoTrack
          trackRef={chosen}
          muted
          playsInline
          className="aspect-video w-full bg-black object-contain"
        />,
        target,
      )
    : null;
}
