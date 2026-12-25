'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Loader2,
  LogIn,
  Menu,
  MicOff,
  Shield,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  spacesApi,
  type OpenChannelMessage,
  type OpenSpaceDetail,
  type SpaceChannel,
} from '@/lib/spaces-api';
import { ChannelIcon } from '@/components/spaces/channel-icon';
import { cn } from '@/lib/utils';

interface ParsedBotCard {
  title?: string;
  description?: string;
  color?: string;
  timestamp?: string;
  thumbnail?: { url?: string };
  image?: { url?: string };
  fields?: Array<{ name?: string; value?: string; inline?: boolean }>;
  footer?: { text?: string };
}

interface ParsedBotPanelComponent {
  type?: string;
  label?: string;
  style?: string;
  url?: string;
  emoji?: string;
}

interface ParsedBotMessage {
  type: 'bot_message';
  text?: string;
  cards?: ParsedBotCard[];
  panels?: Array<{ components?: ParsedBotPanelComponent[] }>;
  isBot?: boolean;
  botName?: string;
  botAvatarUrl?: string;
}

interface ParsedSystemMessage {
  type: 'role_changed' | 'member_joined' | 'member_left' | 'channel_created' | string;
  data?: Record<string, unknown>;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getInitials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function tryParseJson(body: string | null): Record<string, unknown> | null {
  if (!body) return null;
  const trimmed = body.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

/** Lightweight safe inline markdown renderer (**bold**, *italic*, `code`, @mentions, URLs). */
function InlineMarkdown({ text }: { text: string }) {
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+|@[a-zA-Z0-9_.-]+|\*[^*\n]+\*)/g;
  const parts = text.split(tokenRegex);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={idx} className="font-semibold text-zinc-100">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={idx}
              className="rounded bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[12px] text-indigo-200"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={idx} className="italic text-zinc-200">
              {part.slice(1, -1)}
            </em>
          );
        }
        if (part.startsWith('http://') || part.startsWith('https://')) {
          return (
            <a
              key={idx}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-400 hover:underline break-all"
            >
              {part}
            </a>
          );
        }
        if (part.startsWith('@') && part.length > 1) {
          return (
            <span
              key={idx}
              className="rounded bg-indigo-500/20 px-1 text-indigo-300 font-medium"
            >
              {part}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}

function renderSystemLine(sys: ParsedSystemMessage, createdAt: string) {
  const data = sys.data ?? {};
  const name = typeof data.name === 'string' ? data.name : 'Someone';
  const roleName = typeof data.roleName === 'string' ? data.roleName : 'a role';
  const channelName = typeof data.channelName === 'string' ? data.channelName : '';

  let label = '';
  let icon = <Shield className="h-3.5 w-3.5 text-zinc-500 shrink-0" />;

  switch (sys.type) {
    case 'role_changed':
      label = `${name} was given the @${roleName} role.`;
      break;
    case 'member_joined':
      label = `${name} joined the community.`;
      icon = <UserPlus className="h-3.5 w-3.5 text-emerald-400 shrink-0" />;
      break;
    case 'member_left':
      label = `${name} left the community.`;
      break;
    case 'channel_created':
      label = channelName ? `${name} created #${channelName}.` : `${name} created a channel.`;
      break;
    default:
      return null;
  }

  return (
    <div className="flex items-center gap-2 py-0.5 pl-1 text-xs text-zinc-400">
      {icon}
      <span>
        <span className="font-medium text-zinc-300">{label}</span>
      </span>
      <span className="text-[11px] text-zinc-600">{formatTime(createdAt)}</span>
    </div>
  );
}

function BotCardView({ card }: { card: ParsedBotCard }) {
  const accent = card.color && /^#[0-9a-fA-F]{3,8}$/.test(card.color) ? card.color : '#6366f1';

  return (
    <div
      className="mt-2 max-w-lg rounded-lg border border-zinc-800 bg-[#121216] p-3.5 space-y-2.5"
      style={{ borderLeftWidth: 4, borderLeftColor: accent }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          {card.title && (
            <h4 className="text-sm font-semibold text-zinc-100 leading-snug">
              <InlineMarkdown text={card.title} />
            </h4>
          )}
          {card.description && (
            <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-zinc-300">
              <InlineMarkdown text={card.description} />
            </p>
          )}
        </div>
        {card.thumbnail?.url && (
          <img
            src={card.thumbnail.url}
            alt=""
            className="h-16 w-16 shrink-0 rounded-lg object-cover border border-zinc-800"
          />
        )}
      </div>

      {card.fields && card.fields.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {card.fields.map((f, i) => (
            <div
              key={i}
              className={cn('min-w-0', !f.inline && 'sm:col-span-2')}
            >
              {f.name && (
                <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  {f.name}
                </div>
              )}
              {f.value && (
                <div className="text-xs text-zinc-200 break-words">
                  <InlineMarkdown text={f.value} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {card.image?.url && (
        <img
          src={card.image.url}
          alt=""
          className="max-h-72 w-full rounded-lg border border-zinc-800 object-contain"
        />
      )}

      {(card.footer?.text || card.timestamp) && (
        <div className="flex items-center gap-1.5 pt-1 text-[11px] text-zinc-500">
          {card.footer?.text && <span>{card.footer.text}</span>}
          {card.footer?.text && card.timestamp && <span>•</span>}
          {card.timestamp && <span>{formatTime(card.timestamp)}</span>}
        </div>
      )}
    </div>
  );
}

function renderMessageContent(body: string | null) {
  if (!body) return null;
  const parsed = tryParseJson(body);
  if (parsed?.stickerId && typeof parsed.fileUrl === 'string') {
    return (
      <img
        src={parsed.fileUrl}
        alt="Sticker"
        className="mt-1 max-h-40 rounded-lg object-contain"
      />
    );
  }
  return (
    <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-zinc-200">
      <InlineMarkdown text={body} />
    </p>
  );
}

export function OpenCommunityViewer({
  spaceId,
  initialChannelId,
}: {
  spaceId: string;
  initialChannelId?: string;
}) {
  const [detail, setDetail] = useState<OpenSpaceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(initialChannelId ?? null);
  const [messages, setMessages] = useState<OpenChannelMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    spacesApi
      .getOpenSpace(spaceId)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        const preferred =
          (initialChannelId && res.channels.find((c) => c.id === initialChannelId)) ||
          res.channels.find(
            (c) => c.kind === 'text' || c.kind === 'announcement' || c.kind === 'forum'
          ) ||
          res.channels[0];
        if (preferred) setActiveChannelId(preferred.id);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load community');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [spaceId, initialChannelId]);

  const activeChannel = useMemo<SpaceChannel | null>(() => {
    if (!detail || !activeChannelId) return null;
    return detail.channels.find((c) => c.id === activeChannelId) ?? null;
  }, [detail, activeChannelId]);

  useEffect(() => {
    if (!activeChannelId || !detail) return;
    let cancelled = false;
    setMsgLoading(true);
    setMessages([]);
    setHasMore(false);
    setNextCursor(null);

    spacesApi
      .getOpenChannelMessages(spaceId, activeChannelId, { limit: 50 })
      .then((res) => {
        if (cancelled) return;
        const chronological = [...(res.data || [])].reverse();
        setMessages(chronological);
        setHasMore(Boolean(res.hasMore));
        setNextCursor(res.nextCursor ?? null);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'auto' }), 50);
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      })
      .finally(() => {
        if (!cancelled) setMsgLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [spaceId, activeChannelId, detail]);

  const handleLoadOlder = async () => {
    if (!activeChannelId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await spacesApi.getOpenChannelMessages(spaceId, activeChannelId, {
        limit: 50,
        before: nextCursor,
      });
      const older = [...(res.data || [])].reverse();
      setMessages((prev) => [...older, ...prev]);
      setHasMore(Boolean(res.hasMore));
      setNextCursor(res.nextCursor ?? null);
    } finally {
      setLoadingMore(false);
    }
  };

  const groupedChannels = useMemo(() => {
    if (!detail) return [];
    const byCat = new Map<string, SpaceChannel[]>();
    for (const ch of detail.channels) {
      const key = ch.categoryId || '__uncat__';
      const list = byCat.get(key) ?? [];
      list.push(ch);
      byCat.set(key, list);
    }
    const groups: Array<{ id: string; name: string; channels: SpaceChannel[] }> = [];
    for (const cat of detail.categories) {
      const list = byCat.get(cat.id);
      if (list && list.length > 0) {
        groups.push({ id: cat.id, name: cat.name, channels: list });
        byCat.delete(cat.id);
      }
    }
    const uncat = byCat.get('__uncat__');
    if (uncat && uncat.length > 0) {
      groups.push({ id: '__uncat__', name: 'Channels', channels: uncat });
    }
    return groups;
  }, [detail]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-zinc-400 gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading open community...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-center space-y-4">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="text-lg font-semibold text-zinc-100">Community unavailable</h1>
          <p className="text-sm text-zinc-400">
            {error || 'This space is not set to Open Community visibility.'}
          </p>
          <div className="flex justify-center gap-2">
            <Link
              href={`/spaces/${spaceId}`}
              className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
            >
              Open in App
            </Link>
            <Link
              href="/login"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#09090b] text-zinc-100">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Channel Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-zinc-800/80 bg-[#0d0d10] transition-transform md:static md:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-start gap-3 border-b border-zinc-800/80 p-4">
          {detail.space.iconUrl ? (
            <img
              src={detail.space.iconUrl}
              alt={detail.space.name}
              className="h-11 w-11 shrink-0 rounded-xl object-cover border border-zinc-700/60"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-300 font-bold text-sm border border-indigo-500/30">
              {getInitials(detail.space.name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate font-semibold text-sm text-zinc-100">{detail.space.name}</h1>
              {detail.space.verified && (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              )}
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3" /> {detail.space.memberCount}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {detail.space.onlineCount} online
              </span>
            </div>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              <Globe className="h-2.5 w-2.5" /> Open Community
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 md:hidden"
            aria-label="Close channels"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {groupedChannels.map((group) => (
            <div key={group.id}>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {group.name}
              </p>
              <div className="space-y-0.5">
                {group.channels.map((ch) => {
                  const isActive = ch.id === activeChannelId;
                  const vcParticipants =
                    ch.kind === 'voice' ? detail.voiceStates?.[ch.id] ?? [] : [];
                  return (
                    <div key={ch.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChannelId(ch.id);
                          setSidebarOpen(false);
                        }}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                          isActive
                            ? 'bg-zinc-800/90 text-white font-medium'
                            : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
                        )}
                      >
                        <ChannelIcon
                          icon={ch.icon}
                          iconColor={ch.iconColor}
                          kind={ch.kind}
                          isVoiceActive={vcParticipants.length > 0}
                          className="h-4 w-4 shrink-0"
                        />
                        <span className="truncate flex-1">{ch.name}</span>
                        {vcParticipants.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            {vcParticipants.length}
                          </span>
                        )}
                      </button>
                      {vcParticipants.length > 0 && (
                        <div className="ml-6 mt-0.5 mb-1.5 space-y-1">
                          {vcParticipants.map((p) => {
                            const pName = p.name || p.username || 'Member';
                            return (
                              <div
                                key={p.userId}
                                className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-zinc-300"
                              >
                                {p.avatarUrl ? (
                                  <img
                                    src={p.avatarUrl}
                                    alt={pName}
                                    className="h-5 w-5 shrink-0 rounded-full object-cover border border-emerald-500/40"
                                  />
                                ) : (
                                  <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[9px] font-semibold text-zinc-300">
                                    {getInitials(pName)}
                                  </div>
                                )}
                                <span className="truncate flex-1">{pName}</span>
                                {p.deafened ? (
                                  <VolumeX className="h-3 w-3 text-rose-400 shrink-0" />
                                ) : p.muted ? (
                                  <MicOff className="h-3 w-3 text-zinc-500 shrink-0" />
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-zinc-800/80 p-3">
          <Link
            href={
              detail.joined
                ? `/spaces/${spaceId}`
                : `/login?returnTo=${encodeURIComponent(`/spaces/${spaceId}`)}`
            }
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" />
            {detail.joined ? 'Open Full App' : 'Sign In to Join & Chat'}
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#09090b]">
        {/* Header */}
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-zinc-800/80 px-4">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 md:hidden"
            aria-label="Open channels"
          >
            <Menu className="h-5 w-5" />
          </button>
          {activeChannel && (
            <>
              <ChannelIcon
                icon={activeChannel.icon}
                iconColor={activeChannel.iconColor}
                kind={activeChannel.kind}
                className="h-4 w-4 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-sm font-semibold text-zinc-100">
                  {activeChannel.name}
                </h2>
                {activeChannel.topic && (
                  <p className="truncate text-xs text-zinc-500">{activeChannel.topic}</p>
                )}
              </div>
            </>
          )}
          <span className="hidden sm:inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-400">
            Read-only view
          </span>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {activeChannel?.kind === 'voice' ? (() => {
            const participants = detail.voiceStates?.[activeChannel.id] ?? [];
            return (
              <div className="flex h-full flex-col items-center justify-center text-center gap-5 px-4">
                <div className="flex flex-col items-center gap-2">
                  <Volume2 className="h-10 w-10 text-emerald-400" />
                  <p className="text-base font-semibold text-zinc-100">{activeChannel.name}</p>
                  <p className="text-xs text-zinc-400">
                    {participants.length > 0
                      ? `${participants.length} ${participants.length === 1 ? 'person' : 'people'} currently in voice`
                      : 'No one is in this voice channel right now.'}
                  </p>
                </div>

                {participants.length > 0 && (
                  <div className="grid w-full max-w-2xl grid-cols-2 sm:grid-cols-3 gap-3">
                    {participants.map((p) => {
                      const pName = p.name || p.username || 'Member';
                      return (
                        <div
                          key={p.userId}
                          className="flex flex-col items-center gap-2 rounded-xl border border-zinc-800 bg-[#121216] p-4"
                        >
                          {p.avatarUrl ? (
                            <img
                              src={p.avatarUrl}
                              alt={pName}
                              className="h-14 w-14 rounded-full object-cover border-2 border-emerald-500/50"
                            />
                          ) : (
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-800 text-sm font-semibold text-zinc-200 border-2 border-zinc-700">
                              {getInitials(pName)}
                            </div>
                          )}
                          <div className="min-w-0 max-w-full">
                            <p className="truncate text-sm font-medium text-zinc-100">{pName}</p>
                            <p className="truncate text-[11px] text-zinc-500">@{p.username}</p>
                          </div>
                          {(p.muted || p.deafened) && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                              {p.deafened ? (
                                <>
                                  <VolumeX className="h-3 w-3 text-rose-400" /> Deafened
                                </>
                              ) : (
                                <>
                                  <MicOff className="h-3 w-3 text-zinc-400" /> Muted
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <Link
                  href={
                    detail.joined
                      ? `/spaces/${spaceId}/channels/${activeChannel.id}`
                      : `/login?returnTo=${encodeURIComponent(`/spaces/${spaceId}/channels/${activeChannel.id}`)}`
                  }
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
                >
                  {detail.joined ? 'Join Voice Channel' : 'Sign in to Join Voice'}
                </Link>
              </div>
            );
          })() : msgLoading ? (
            <div className="flex h-full items-center justify-center text-zinc-500 gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center gap-2 text-zinc-500">
              <p className="text-sm text-zinc-300">No messages yet</p>
              <p className="text-xs">Be the first to post by joining the community.</p>
            </div>
          ) : (
            <div className="mx-auto max-w-4xl space-y-4">
              {hasMore && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadOlder}
                    disabled={loadingMore}
                    className="rounded-full border border-zinc-800 bg-zinc-900 px-4 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {loadingMore ? 'Loading...' : 'Load older messages'}
                  </button>
                </div>
              )}

              {messages.map((msg) => {
                const parsed = tryParseJson(msg.body);

                // System events (role_changed, member_joined, etc.)
                if (
                  msg.kind === 'system' ||
                  (parsed &&
                    typeof parsed.type === 'string' &&
                    ['role_changed', 'member_joined', 'member_left', 'channel_created'].includes(
                      parsed.type
                    ))
                ) {
                  const rendered = parsed
                    ? renderSystemLine(parsed as unknown as ParsedSystemMessage, msg.createdAt)
                    : null;
                  if (rendered) {
                    return <React.Fragment key={msg.id}>{rendered}</React.Fragment>;
                  }
                }

                // Bot messages with embeds/cards/panels
                const botMsg =
                  parsed && parsed.type === 'bot_message'
                    ? (parsed as unknown as ParsedBotMessage)
                    : null;

                const isBot = Boolean(botMsg?.isBot || botMsg?.botName);
                const displayName =
                  botMsg?.botName ||
                  msg.sender?.name ||
                  msg.sender?.username ||
                  'Member';
                const avatarUrl = botMsg?.botAvatarUrl || msg.sender?.avatarUrl || null;
                const isImage = msg.mimeType?.startsWith('image/');
                const isVideo = msg.mimeType?.startsWith('video/');
                const isAudio = msg.mimeType?.startsWith('audio/');
                const mediaSrc =
                  msg.fileKey &&
                  (msg.fileKey.startsWith('http://') || msg.fileKey.startsWith('https://'))
                    ? msg.fileKey
                    : null;

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={displayName}
                        className="h-9 w-9 shrink-0 rounded-full object-cover border border-zinc-800"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-300">
                        {getInitials(displayName)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-zinc-100">{displayName}</span>
                        {isBot && (
                          <span className="rounded bg-indigo-500/20 border border-indigo-500/30 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-300">
                            BOT
                          </span>
                        )}
                        {!isBot && msg.sender?.verified && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" />
                        )}
                        <span className="text-[11px] text-zinc-500">
                          {formatTime(msg.createdAt)}
                        </span>
                        {msg.editedAt && (
                          <span className="text-[10px] text-zinc-600">(edited)</span>
                        )}
                      </div>

                      {msg.replyPreview && (
                        <div className="mt-1 mb-1 border-l-2 border-zinc-700 pl-2 text-xs text-zinc-500 truncate">
                          {msg.replyPreview.deleted
                            ? 'Original message deleted'
                            : msg.replyPreview.body || 'Attachment'}
                        </div>
                      )}

                      {msg.deleted ? (
                        <p className="text-xs italic text-zinc-600">Message deleted</p>
                      ) : botMsg ? (
                        <>
                          {botMsg.text && (
                            <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-zinc-200">
                              <InlineMarkdown text={botMsg.text} />
                            </p>
                          )}
                          {botMsg.cards?.map((card, i) => (
                            <BotCardView key={i} card={card} />
                          ))}
                          {botMsg.panels && botMsg.panels.length > 0 && (
                            <div className="mt-2 flex flex-col gap-1.5">
                              {botMsg.panels.map((panel, pi) => (
                                <div key={pi} className="flex flex-wrap gap-2">
                                  {panel.components?.map((comp, ci) => (
                                    <span
                                      key={ci}
                                      className={cn(
                                        'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium select-none',
                                        comp.style === 'Primary'
                                          ? 'border-indigo-500/40 bg-indigo-600/80 text-white opacity-90'
                                          : 'border-zinc-700 bg-zinc-800 text-zinc-200 opacity-90'
                                      )}
                                      title="Sign in to interact"
                                    >
                                      {comp.emoji && <span>{comp.emoji}</span>}
                                      {comp.label || 'Action'}
                                    </span>
                                  ))}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          {renderMessageContent(msg.body)}
                          {mediaSrc && isImage && (
                            <img
                              src={mediaSrc}
                              alt="Attachment"
                              className="mt-2 max-h-96 rounded-xl border border-zinc-800 object-contain"
                            />
                          )}
                          {mediaSrc && isVideo && (
                            <video
                              src={mediaSrc}
                              controls
                              preload="metadata"
                              className="mt-2 max-h-96 rounded-xl border border-zinc-800"
                            />
                          )}
                          {mediaSrc && isAudio && (
                            <audio
                              src={mediaSrc}
                              controls
                              preload="none"
                              className="mt-2 w-full max-w-sm"
                            />
                          )}
                        </>
                      )}

                      {msg.reactions && msg.reactions.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {msg.reactions.map((r) => (
                            <span
                              key={r.emoji}
                              className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-300"
                            >
                              <span>{r.emoji}</span>
                              <span className="text-[11px] text-zinc-500">{r.count}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Sticky bottom CTA */}
        <div className="shrink-0 border-t border-zinc-800/80 bg-[#0d0d10] px-4 py-3">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-zinc-400">
              Viewing <span className="font-medium text-zinc-200">{detail.space.name}</span> — no
              login or join required to read channels.
            </p>
            <Link
              href={
                detail.joined
                  ? `/spaces/${spaceId}`
                  : `/login?returnTo=${encodeURIComponent(`/spaces/${spaceId}`)}`
              }
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              {detail.joined ? 'Open in App' : 'Sign in to chat'}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
