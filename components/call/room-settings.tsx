'use client';

import { useEffect, useState } from 'react';
import { LocalAudioTrack, Track, type Room } from 'livekit-client';
import { create } from 'zustand';
import { toast } from '@/components/ui/use-toast';

export const useLayoutChoice = create(() => ({ columns: 0, height: 720, fps: 30 }));
export function captureOptions(audio: boolean) {
  const { height, fps } = useLayoutChoice.getState();
  return { audio, resolution: { width: (height * 16) / 9, height, frameRate: fps } };
}

export function RoomSettings({ room }: { room: Room }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [status, setStatus] = useState('');
  const settings = useLayoutChoice();
  const mic = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track;
  useEffect(() => {
    const media = navigator.mediaDevices;
    const refresh = () =>
      media
        ?.enumerateDevices()
        .then(setDevices)
        .catch(() => setDevices([]));
    refresh();
    media?.addEventListener('devicechange', refresh);
    let disposed = false;
    async function sample() {
      const tracks = [
        ...room.localParticipant.trackPublications.values(),
        ...Array.from(room.remoteParticipants.values()).flatMap((p) => [
          ...p.trackPublications.values(),
        ]),
      ];
      const track = tracks.find((p) => p.track)?.track;
      const stats = await track?.getRTCStatsReport().catch(() => undefined);
      let delay = '';
      stats?.forEach((row) => {
        if (
          row.type === 'candidate-pair' &&
          row.state === 'succeeded' &&
          row.nominated &&
          row.currentRoundTripTime != null
        )
          delay = ' · ' + Math.round(row.currentRoundTripTime * 1000) + ' ms RTT';
      });
      if (!disposed) setStatus(room.localParticipant.connectionQuality + delay);
    }
    void sample();
    const timer = setInterval(sample, 2500);
    return () => {
      disposed = true;
      clearInterval(timer);
      media?.removeEventListener('devicechange', refresh);
    };
  }, [room]);
  const failed = () => toast({ title: 'Could not apply audio setting', variant: 'destructive' });
  return (
    <div className="space-y-3 border-t pt-3">
      <p className="text-xs capitalize text-muted-foreground">Connection · {status}</p>
      {(['audioinput', 'audiooutput'] as const).map((kind) => {
        const choices = devices.filter((d) => d.kind === kind && d.deviceId);
        if (!choices.length || (kind === 'audiooutput' && !('setSinkId' in HTMLMediaElement.prototype)))
          return null;
        return (
          <label key={kind} className="block">
            {kind === 'audioinput' ? 'Microphone' : 'Speaker'}
            <select
              className="mt-1 block w-full rounded-lg border bg-background p-2"
              defaultValue={room.getActiveDevice(kind)}
              onChange={async (e) => {
                const select = e.currentTarget;
                const previous = room.getActiveDevice(kind);
                try {
                  if (!(await room.switchActiveDevice(kind, select.value))) throw Error();
                } catch {
                  select.value = previous ?? '';
                  failed();
                }
              }}
            >
              {choices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Device ' + (i + 1)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      {mic instanceof LocalAudioTrack &&
        (['noiseSuppression', 'echoCancellation'] as const).map(
          (key) =>
            navigator.mediaDevices.getSupportedConstraints()[key] && (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  defaultChecked={mic.mediaStreamTrack.getSettings()[key]}
                  onChange={async (e) => {
                    const box = e.currentTarget;
                    box.disabled = true;
                    try {
                      await mic.restartTrack({
                        ...mic.mediaStreamTrack.getConstraints(),
                        [key]: box.checked,
                      });
                    } catch {
                      box.checked = !box.checked;
                      failed();
                    } finally {
                      box.disabled = false;
                    }
                  }}
                />
                {key === 'echoCancellation' ? 'Echo cancellation' : 'Noise suppression'}
              </label>
            ),
        )}
      {(['columns', 'height', 'fps'] as const).map((key) => (
        <label key={key} className="flex items-center justify-between">
          {{ columns: 'Grid columns', height: 'Next share', fps: 'Frame rate' }[key]}
          <select
            className="rounded-lg border bg-background p-1"
            value={settings[key]}
            onChange={(e) => useLayoutChoice.setState({ [key]: Number(e.target.value) })}
          >
            {{ columns: [0, 1, 2, 3, 4], height: [360, 720, 1080], fps: [15, 30, 60] }[key].map((n) => (
              <option key={n} value={n}>
                {n || 'Auto'}
                {key === 'height' ? 'p' : key === 'fps' ? ' fps' : ''}
              </option>
            ))}
          </select>
        </label>
      ))}
      {document.pictureInPictureEnabled && (
        <button
          type="button"
          className="w-full rounded-xl bg-secondary p-2"
          onClick={async () => {
            try {
              if (document.pictureInPictureElement) return await document.exitPictureInPicture();
              const videos = Array.from(document.querySelectorAll('video')).filter(
                (v) => v.srcObject && v.readyState >= 2 && v.offsetWidth,
              );
              const video = videos.sort((a, b) => b.offsetWidth - a.offsetWidth)[0];
              if (!video) throw Error();
              await video.requestPictureInPicture();
            } catch {
              toast({ title: 'Open a live video or screen share first' });
            }
          }}
        >
          Picture in picture
        </button>
      )}
    </div>
  );
}
