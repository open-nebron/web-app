'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Globe, Maximize2, Minimize2, Users, X } from 'lucide-react';
import {
  leaveBotActivity,
  sendActivityAction,
  submitActivityScore,
  type LaunchedActivitySession,
} from '@/lib/bot-interactions-api';
import { toast } from '@/components/ui/use-toast';

interface ActivityPlayerModalProps {
  session: LaunchedActivitySession;
  inlineDefault?: boolean;
  onClose: () => void;
}

export function ActivityPlayerModal({
  session,
  inlineDefault = false,
  onClose,
}: ActivityPlayerModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [expanded, setExpanded] = useState(!inlineDefault);
  const [inlineHeight, setInlineHeight] = useState(440);
  const [players, setPlayers] = useState(session.players || []);
  const stateRef = useRef<unknown>(session.state ?? null);
  const playersRef = useRef(session.players || []);
  // Sandboxed iframes without allow-same-origin have opaque origin "null", so targetOrigin must be "*".
  // Identity is strictly guaranteed by checking event.source === iframeRef.current.contentWindow.
  const guestOriginRef = useRef<string>('*');

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  // Send typed guest message to the exact mounted activity iframe window
  const postToGuest = (msg: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        { __nebronActivity: true, direction: 'to-guest', ...msg },
        guestOriginRef.current || '*'
      );
    } catch {
      // ignore if frame navigated away
    }
  };

  const sendInit = () => {
    postToGuest({
      kind: 'init',
      payload: {
        user: session.user,
        context: session.context,
        players: playersRef.current,
        state: stateRef.current,
      },
    });
  };

  // Realtime SSE stream for multiplayer state & player roster
  useEffect(() => {
    const streamUrl = `/api/bots/activities/session/${encodeURIComponent(
      session.context.instanceId
    )}/stream?ticket=${encodeURIComponent(session.ticket)}`;
    const es = new EventSource(streamUrl);

    es.addEventListener('state', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data);
        stateRef.current = data;
        postToGuest({ kind: 'event', event: 'state', data });
      } catch {
        // ignore malformed event
      }
    });

    es.addEventListener('players', (ev) => {
      try {
        const list = JSON.parse((ev as MessageEvent).data);
        if (Array.isArray(list)) {
          setPlayers(list);
          postToGuest({ kind: 'event', event: 'players', data: list });
        }
      } catch {
        // ignore malformed event
      }
    });

    return () => {
      es.close();
      void leaveBotActivity(session.context.instanceId, session.ticket).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.context.instanceId, session.ticket]);

  // PostMessage Bridge handler (strictly validates source window, origin & launch ticket)
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const isOpaqueSandbox = event.origin === 'null';
      if (!isOpaqueSandbox && session.frameOrigin && event.origin !== session.frameOrigin) return;

      const msg = event.data;
      if (!msg || msg.__nebronActivity !== true || msg.direction !== 'to-host') return;
      if (msg.ticket && msg.ticket !== session.ticket) return;

      guestOriginRef.current = isOpaqueSandbox ? '*' : (event.origin || '*');

      const reply = (ok: boolean, payload: unknown) => {
        if (!msg.id) return;
        postToGuest({
          kind: 'response',
          id: msg.id,
          ok,
          ...(ok ? { result: payload } : { error: String(payload || 'Error') }),
        });
      };

      try {
        switch (msg.method) {
          case 'ready': {
            reply(true, {
              user: session.user,
              context: session.context,
              players: playersRef.current,
              state: stateRef.current,
            });
            break;
          }
          case 'game.sendAction': {
            const actionName = String(msg.params?.action || '').trim();
            if (!actionName) throw new Error('Action name is required');
            await sendActivityAction(
              session.context.instanceId,
              session.ticket,
              actionName,
              msg.params?.payload ?? null
            );
            reply(true, { ok: true });
            break;
          }
          case 'game.submitScore': {
            const score = Number(msg.params?.score ?? 0);
            const res = await submitActivityScore(
              session.context.instanceId,
              session.ticket,
              score,
              msg.params?.meta ?? null
            );
            reply(true, res);
            break;
          }
          case 'ui.resize': {
            const nextH = Number(msg.params?.height ?? 440);
            if (Number.isFinite(nextH)) {
              setInlineHeight(Math.max(200, Math.min(900, Math.round(nextH))));
            }
            reply(true, { ok: true });
            break;
          }
          case 'ui.expandFullscreen': {
            setExpanded(true);
            reply(true, { ok: true });
            break;
          }
          case 'ui.toast': {
            const message = String(msg.params?.message || '').slice(0, 200);
            if (message) {
              toast({
                title: session.activity.name,
                description: message,
              });
            }
            reply(true, { ok: true });
            break;
          }
          case 'ui.copy': {
            const text = String(msg.params?.text || '').slice(0, 2000);
            if (!text) throw new Error('Text is required');
            await navigator.clipboard.writeText(text);
            reply(true, { ok: true });
            break;
          }
          case 'ui.close': {
            reply(true, { ok: true });
            onClose();
            break;
          }
          default:
            reply(false, `Unknown method: ${String(msg.method)}`);
        }
      } catch (err: any) {
        reply(false, err?.message || 'Bridge error');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, onClose]);

  const header = (
    <div className="px-3.5 py-2.5 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between gap-2 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <div className="h-7 w-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
          <Gamepad2 className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-white truncate">
              {session.activity.name}
            </span>
            {session.activity.sourceType === 'external' && session.activity.externalDomain && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 shrink-0">
                <Globe className="w-2.5 h-2.5" />
                {session.activity.externalDomain}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-zinc-400">
            <Users className="w-2.5 h-2.5" />
            <span>{players.length} playing</span>
            <div className="flex -space-x-1.5 ml-1">
              {players.slice(0, 5).map((p) =>
                p.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={p.id}
                    src={p.avatarUrl}
                    alt={p.displayName}
                    title={p.displayName}
                    className="h-4 w-4 rounded-full border border-zinc-950 object-cover"
                  />
                ) : (
                  <div
                    key={p.id}
                    title={p.displayName}
                    className="h-4 w-4 rounded-full border border-zinc-950 bg-indigo-600 text-[8px] font-bold text-white flex items-center justify-center"
                  >
                    {p.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          title={expanded ? 'Collapse inline' : 'Expand fullscreen'}
        >
          {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 hover:bg-zinc-800 transition-colors"
          title="Close game"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  const frame = (
    <iframe
      ref={iframeRef}
      src={session.launchUrl}
      onLoad={sendInit}
      sandbox="allow-scripts allow-pointer-lock"
      allow="autoplay; fullscreen; clipboard-write"
      referrerPolicy="no-referrer"
      title={session.activity.name}
      className="w-full flex-1 border-0 bg-black"
    />
  );

  if (expanded) {
    return (
      <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5">
        <div className="w-full max-w-5xl h-[92vh] rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden flex flex-col shadow-2xl">
          {header}
          {frame}
        </div>
      </div>
    );
  }

  return (
    <div
      className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden flex flex-col max-w-xl w-full shadow-md"
      style={{ height: inlineHeight + 52 }}
    >
      {header}
      {frame}
    </div>
  );
}
