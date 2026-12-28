'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';

type Pending = {
  id: string;
  body: string;
  at: number;
  failed?: boolean;
  delayed?: boolean;
  silent: boolean;
};
export function DeliveryOptions({ id, text, sent }: { id: string; text: string; sent: () => void }) {
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState('');
  const [silent, setSilent] = useState(false);
  const [busy, setBusy] = useState(false);
  const user = useAuthStore((s) => s.user?.userId);
  const client = useQueryClient();
  const path = '/api/chat/conversations/' + id;
  const queue = useQuery({
    queryKey: ['scheduled', user, id],
    queryFn: () => apiFetch<Pending[]>(path + '/scheduled'),
    enabled: open,
    retry: false,
    refetchInterval: open ? 15000 : false,
    gcTime: 0,
  });
  const at = Date.parse(when);
  const valid = at > Date.now() && at <= Date.now() + 30 * 86400000;
  async function submit(later: boolean) {
    if (busy || !text.trim() || (later && !valid)) return;
    setBusy(true);
    try {
      await apiFetch(path + (later ? '/scheduled' : '/messages'), {
        method: 'POST',
        body: JSON.stringify({
          body: text.trim(),
          silent: later ? silent : true,
          ...(later ? { at } : {}),
        }),
      });
      if (!later) {
        void client.invalidateQueries({ queryKey: ['messages', id] });
        void client.invalidateQueries({ queryKey: ['conversations'] });
      }
      sent();
      setOpen(false);
      setWhen('');
      setSilent(false);
      toast({ title: later ? 'Message scheduled' : 'Sent silently' });
    } catch (error) {
      toast({
        title: 'Delivery failed',
        description: error instanceof Error ? error.message : 'Try again',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          title="Schedule or send silently"
          aria-label="Delivery options"
          className="mb-0.5 size-8 shrink-0 rounded-full text-muted-foreground"
        >
          <Clock className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" className="max-h-[75dvh] overflow-y-auto rounded-2xl space-y-3 text-sm">
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          disabled={!text.trim() || busy}
          onClick={() => submit(false)}
        >
          Send silently now
        </Button>
        <label className="block font-medium">
          Schedule within 30 days
          <input
            type="datetime-local"
            className="mt-2 w-full rounded-lg border bg-background p-2"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
        <label className="flex gap-2">
          <input type="checkbox" checked={silent} onChange={(e) => setSilent(e.target.checked)} />
          Without notifications
        </label>
        <Button
          type="button"
          className="w-full"
          disabled={!text.trim() || !valid || busy}
          onClick={() => submit(true)}
        >
          Schedule message
        </Button>
        {!text.trim() && (
          <p className="text-xs text-muted-foreground">Type a message to enable delivery options.</p>
        )}
        {queue.isError && <p>Schedule unavailable</p>}
        {queue.data?.map((job) => (
          <div key={job.id} className="border-t pt-2 text-xs">
            <p className="truncate">{job.body}</p>
            <p className="text-muted-foreground">
              {job.failed
                ? 'Delivery failed'
                : job.delayed
                  ? 'Delivery unconfirmed'
                  : new Date(job.at).toLocaleString()}
              {job.silent ? ' · Silent' : ''}
            </p>
            <button
              className="mt-1 underline"
              onClick={async () => {
                try {
                  await apiFetch(path + '/scheduled/' + job.id, { method: 'DELETE' });
                } catch {
                  toast({ title: 'Could not cancel delivery' });
                }
                void queue.refetch();
              }}
            >
              {job.failed || job.delayed ? 'Dismiss' : 'Cancel'}
            </button>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
