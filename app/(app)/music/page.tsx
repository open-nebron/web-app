'use client';

import { useEffect, useState } from 'react';
import { ShareDialog } from '@/components/social/ShareDialog';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';

const origin = 'https://music.zenuxs.in';
export default function Music() {
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState('');
  const [id, setId] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const track = new URLSearchParams(window.location.search).get('share');
    if (track && /^[a-zA-Z0-9_-]{1,64}$/.test(track)) {
      setId(track);
      setOpen(true);
    }
  }, []);
  useEffect(() => {
    if (!sharing) return;
    const player = window.opener;
    if (!player) return;
    let active = true;
    let requests = Promise.resolve();
    function publish(sample: unknown) {
      requests = requests.then(async () => {
        if (!active && sample) return;
        await apiFetch('/api/core/me/activity/zenuxs', { method: 'PUT', body: JSON.stringify({ sample }) });
        if (active) setStatus(sample ? 'Sharing your current track' : 'Waiting for playback');
      }).catch(() => { if (active) setStatus('Couldn’t update activity. Retrying automatically.'); });
    }
    function receive(event: MessageEvent) {
      if (event.source === player && event.origin === origin && event.data?.type === 'zenuxs-track') {
        publish(event.data.sample);
      }
    }
    function request() {
      if (player.closed) { setSharing(false); return; }
      player.postMessage({ type: 'nebron-track-request' }, origin);
    }
    window.addEventListener('message', receive);
    request();
    const timer = setInterval(request, 12000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('message', receive);
      publish(null);
    };
  }, [sharing]);
  return <main className="mx-auto max-w-lg space-y-5 p-8">
    <h1 className="text-2xl font-bold">Zenuxs Music</h1>
    {id ? <>
      <Button onClick={() => setOpen(true)}>Share track</Button>
      <ShareDialog contentType="message" contentId={id} customUrl={origin+'/track/'+id}
        previewText={origin+'/track/'+id} title="Share music" open={open} onOpenChange={setOpen}/>
    </> : <>
      <p className="text-sm text-muted-foreground">Keep this window open to share the current song, artist and playback progress with your Nebron music audience. Closing it clears activity within 35 seconds.</p>
      <a className="block underline" href="/settings/connections" target="_blank" rel="noopener">Review audience</a>
      <Button onClick={() => {
        if (!window.opener) { setStatus('Open this page from Connect in Zenuxs Music.'); return; }
        setStatus(''); setSharing(!sharing);
      }}>{sharing ? 'Stop sharing' : 'Share listening activity'}</Button>
      <p role="status">{status}</p>
    </>}
  </main>;
}
