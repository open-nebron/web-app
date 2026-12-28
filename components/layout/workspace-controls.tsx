'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import type { Conversation } from '@/lib/chat-types';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const accents = {
  Mono: '',
  Mint: '158 62% 43%',
  Amber: '38 95% 55%',
  Rose: '348 79% 62%',
  Lilac: '275 76% 72%',
};
export function WorkspaceControls() {
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(256);
  const [density, setDensity] = useState('Comfortable');
  const [accent, setAccent] = useState('Mono');
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const client = useQueryClient();
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('nebron:appearance') || '{}');
      if (saved.width >= 210 && saved.width <= 380) setWidth(saved.width);
      if (saved.density) setDensity(saved.density);
      if (saved.accent in accents) setAccent(saved.accent);
    } catch {}
    setReady(true);
    const show = () => setOpen(true);
    window.addEventListener('appearance', show);
    return () => window.removeEventListener('appearance', show);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    root.style.setProperty('--sidebar-width', width + 'px');
    root.dataset.density = density;
    const color = accents[accent as keyof typeof accents];
    root.style.setProperty('--primary', color);
    root.style.setProperty('--primary-foreground', color ? '0 0% 5%' : '');
    root.style.setProperty('--ring', color);
    try {
      localStorage.setItem('nebron:appearance', JSON.stringify({ width, density, accent }));
    } catch {}
  }, [ready, width, density, accent]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !e.altKey ||
        !['ArrowUp', 'ArrowDown'].includes(e.key) ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        document.querySelector('[role=dialog]')
      )
        return;
      const list = client.getQueryData<Conversation[]>(['conversations', 'all']);
      if (!list?.length) return;
      e.preventDefault();
      const i = list.findIndex((c) => path === '/chat/' + c.id);
      const next = i < 0 ? 0 : (i + (e.key === 'ArrowUp' ? -1 : 1) + list.length) % list.length;
      router.push('/chat/' + list[next].id);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [client, router, path]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogTitle>Workspace appearance</DialogTitle>
        <label className="text-sm">
          Desktop sidebar · {width}px
          <input
            type="range"
            min="210"
            max="380"
            value={width}
            onChange={(e) => setWidth(e.target.valueAsNumber)}
            className="mt-3 w-full accent-foreground"
          />
        </label>
        <fieldset>
          <legend className="mb-2 text-sm">Message density</legend>
          <div className="flex rounded-xl bg-muted p-1">
            {['Compact', 'Comfortable', 'Spacious'].map((d) => (
              <button
                key={d}
                aria-pressed={density === d}
                onClick={() => setDensity(d)}
                className="flex-1 rounded-lg py-2 text-xs aria-pressed:bg-background"
              >
                {d}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-3 text-sm">Accent · {accent}</legend>
          <div className="flex gap-4">
            {Object.entries(accents).map(([name, color]) => (
              <button
                key={name}
                aria-label={name}
                title={name}
                aria-pressed={accent === name}
                onClick={() => setAccent(name)}
                style={{ background: color ? 'hsl(' + color + ')' : 'hsl(var(--foreground))' }}
                className="size-8 rounded-full ring-offset-2 ring-offset-background aria-pressed:ring-2 ring-foreground"
              />
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-muted-foreground">
          Ctrl / ⌘ K opens commands. Alt ↑ and Alt ↓ switch chats.
        </p>
      </DialogContent>
    </Dialog>
  );
}
