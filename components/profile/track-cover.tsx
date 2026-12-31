'use client';

import { useState } from 'react';
import { Music2 } from 'lucide-react';
import type { TrackActivity } from '@/lib/live-activity';

export function TrackCover({item}: {item: TrackActivity}) {
  const [failed,setFailed] = useState('');
  const src = item.kind === 'zenuxs' ? 'https://i.ytimg.com/vi/'+encodeURIComponent(item.id)+'/mqdefault.jpg' : item.artwork;
  return <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-foreground/10">
    {src && failed !== src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img alt="" className="size-full object-cover" src={src} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(src)}/>
    ) : <Music2 className="size-5"/>}
  </div>;
}
