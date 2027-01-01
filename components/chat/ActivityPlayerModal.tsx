'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  Globe,
  LogOut,
  Maximize2,
  Minus,
  Users,
} from 'lucide-react';
import {
  leaveBotActivity,
  sendActivityAction,
  submitActivityScore,
  type LaunchedActivitySession,
} from '@/lib/bot-interactions-api';
import { useActivityStore } from '@/lib/activity-store';
import { toast } from '@/components/ui/use-toast';

interface ActivityPlayerModalProps {
  session: LaunchedActivitySession;
  minimized?: boolean;
  onMinimize: () => void;
  onExpand: () => void;
  onLeave: () => void;
}

export function ActivityPlayerModal({
  session,
  minimized = false,
  onMinimize,
  onExpand,
  onLeave,
}: ActivityPlayerModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [players, setPlayers] = useState(session.players || []);
  const stateRef = useRef<unknown>(session.state ?? null);
  const playersRef = useRef(session.players || []);
  // Sandboxed iframes without allow-same-origin have opaque origin "null", so targetOrigin must be "*".
  // Identity is strictly guaranteed by checking event.source === iframeRef.current.contentWindow.
  const guestOriginRef = useRef<string>('*');

  // Draggable position for the minimized floating popup
  const [pipPos, setPipPos] = useState<{ right: number; bottom: number }>({
    right: 20,
    bottom: 20,
  });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startRight: number;
    startBottom: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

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

  // Realtime SSE stream stays alive across minimized <-> expanded and channel switches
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
            reply(true, { ok: true });
            break;
          }
          case 'ui.expandFullscreen': {
            onExpand();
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
            onLeave();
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
  }, [session, onExpand, onLeave]);

  // Pointer drag handlers for minimized floating popup
  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!minimized) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startRight: pipPos.right,
      startBottom: pipPos.bottom,
      moved: false,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;
    const maxRight = Math.max(12, window.innerWidth - 300);
    const maxBottom = Math.max(12, window.innerHeight - 76);
    setPipPos({
      right: Math.max(12, Math.min(maxRight, d.startRight - dx)),
      bottom: Math.max(12, Math.min(maxBottom, d.startBottom - dy)),
    });
  };

  const handlePipPointerUp = () => {
    dragRef.current = null;
  };

  // Single persistent DOM tree so the iframe (game state, SSE, Web Audio) NEVER unmounts on minimize/expand!
  return (
    <div
      className={
        minimized
          ? 'fixed z-[95] w-[296px] rounded-2xl border border-emerald-500/40 bg-zinc-950/95 backdrop-blur-md shadow-[0_14px_40px_rgba(0,0,0,0.6)] overflow-hidden transition-[box-shadow,border-color] duration-150 select-none'
          : 'fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4'
      }
      style={minimized ? { right: pipPos.right, bottom: pipPos.bottom } : undefined}
    >
      <div
        className={
          minimized
            ? 'flex flex-col'
            : 'w-full max-w-[1060px] h-[92vh] rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden flex flex-col shadow-2xl'
        }
      >
        {/* Header (doubles as draggable popup bar when minimized) */}
        <div
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          onPointerCancel={handlePipPointerUp}
          className={
            minimized
              ? 'px-3 py-2.5 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing'
              : 'px-3.5 py-2 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between gap-2 shrink-0'
          }
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-4 h-4 text-emerald-400" />
              {minimized && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-zinc-950 animate-pulse" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-white truncate">
                  {session.activity.name}
                </span>
                {!minimized &&
                  session.activity.sourceType === 'external' &&
                  session.activity.externalDomain && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 shrink-0">
                      <Globe className="w-2.5 h-2.5" />
                      {session.activity.externalDomain}
                    </span>
                  )}
              </div>
              <div className="flex items-center gap-1.5 text-[10.5px] text-zinc-400">
                <Users className="w-2.5 h-2.5" />
                <span>
                  {minimized ? `Active · ${players.length} playing` : `${players.length} playing`}
                </span>
                {!minimized && (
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
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {minimized ? (
              <>
                <button
                  type="button"
                  onClick={onExpand}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors"
                  title="Return to game"
                >
                  <Maximize2 className="w-3 h-3" />
                  Open
                </button>
                <button
                  type="button"
                  onClick={onLeave}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-300 hover:bg-red-500/15 transition-colors"
                  title="Leave activity"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onMinimize}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-zinc-800 text-[11px] font-medium transition-colors"
                  title="Minimize to floating popup (stays in activity)"
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Minimize</span>
                </button>
                <button
                  type="button"
                  onClick={onLeave}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 text-[11px] font-semibold transition-colors"
                  title="Leave activity"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Iframe stays mounted while minimized so SSE, state & turn sound alerts keep running! */}
        <iframe
          ref={iframeRef}
          src={session.launchUrl}
          onLoad={sendInit}
          sandbox="allow-scripts allow-pointer-lock"
          allow="autoplay; fullscreen; clipboard-write"
          referrerPolicy="no-referrer"
          title={session.activity.name}
          className={
            minimized
              ? 'hidden'
              : 'w-full flex-1 border-0 bg-black'
          }
        />
      </div>
    </div>
  );
}

export function GlobalActivityHost() {
  const session = useActivityStore((s) => s.session);
  const mode = useActivityStore((s) => s.mode);
  const minimize = useActivityStore((s) => s.minimize);
  const expand = useActivityStore((s) => s.expand);
  const leave = useActivityStore((s) => s.leave);

  if (!session) return null;

  return (
    <ActivityPlayerModal
      session={session}
      minimized={mode === 'minimized'}
      onMinimize={minimize}
      onExpand={expand}
      onLeave={leave}
    />
  );
}
