'use client';

import React from 'react';
import '@livekit/components-styles';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useTracks,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { Radio, WifiOff } from 'lucide-react';
import { resolveLivekitPublicUrl } from '@/lib/live-api';

interface LivePlayerProps {
  token: string | null;
  livekitUrl: string | null;
  streamEnded: boolean;
  hostUsername?: string;
}

function SubscriberStage({ hostUsername }: { hostUsername?: string }) {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: false },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: true }
  );

  const primaryTrack = tracks.find((t) => Boolean(t.publication)) as
    | import('@livekit/components-react').TrackReference
    | undefined;

  if (!primaryTrack) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full text-center p-6 text-white/80 space-y-2">
        <Radio className="w-10 h-10 text-red-500 animate-pulse" />
        <p className="text-sm font-semibold">
          Waiting for {hostUsername ? `@${hostUsername}` : 'broadcaster'} video feed...
        </p>
        <p className="text-xs text-white/60 max-w-sm">
          Connected to room. Video will appear automatically once broadcaster publishes media.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center">
      <VideoTrack
        trackRef={primaryTrack}
        className="w-full h-full object-contain"
      />
      <RoomAudioRenderer />
    </div>
  );
}

export function LivePlayer({
  token,
  livekitUrl,
  streamEnded,
  hostUsername,
}: LivePlayerProps) {
  if (streamEnded) {
    return (
      <div
        data-testid="live-player-ended"
        className="w-full h-full min-h-[360px] rounded-xl bg-zinc-950 border flex flex-col items-center justify-center text-center p-8 text-white space-y-2"
      >
        <WifiOff className="w-10 h-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Stream ended</h2>
        <p className="text-xs text-zinc-400">
          This broadcast has finished. Thanks for watching!
        </p>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="w-full h-full min-h-[360px] rounded-xl bg-zinc-950 border flex flex-col items-center justify-center text-center p-8 text-zinc-300 space-y-2">
        <Radio className="w-8 h-8 text-red-500 animate-pulse" />
        <p className="text-sm font-medium">Connecting to live stream...</p>
      </div>
    );
  }

  const serverUrl = resolveLivekitPublicUrl(livekitUrl);

  return (
    <div
      data-testid="live-player"
      className="relative w-full h-full min-h-[360px] rounded-xl overflow-hidden bg-black border"
    >
      <LiveKitRoom
        serverUrl={serverUrl}
        token={token}
        connect={true}
        audio={false}
        video={false}
        className="w-full h-full"
      >
        <SubscriberStage hostUsername={hostUsername} />
      </LiveKitRoom>
    </div>
  );
}
