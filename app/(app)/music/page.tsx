'use client';

import { useEffect, useState } from 'react';
import { ShareDialog } from '@/components/social/ShareDialog';

import { Button } from '@/components/ui/button';

const origin = 'https://music.zenuxs.in';
export default function Music() {

  const [id, setId] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const track = new URLSearchParams(window.location.search).get('share');
    if (track && /^[a-zA-Z0-9_-]{1,64}$/.test(track)) {
      setId(track);
      setOpen(true);
    }
  }, []);
  return <main className="mx-auto max-w-lg space-y-5 p-8">
    <h1 className="text-2xl font-bold">Zenuxs Music</h1>
    {id ? <>
      <Button onClick={() => setOpen(true)}>Share track</Button>
      <ShareDialog contentType="message" contentId={id} customUrl={origin+'/track/'+id}
        previewText={origin+'/track/'+id} title="Share music" open={open} onOpenChange={setOpen}/>
    </> : <>
      <p className="text-sm text-muted-foreground">Sign in with the same Zenuxs account in Music. Sharing is on by default for verified accounts. You can turn it off in Music. You can close this window.</p>
      <Button asChild><a href={origin+'/connect?tab=nebron'}>Manage sharing in Music</a></Button>
      <a className="block underline" href="/settings/connections">Review music audience</a>
    </>}
  </main>;
}
