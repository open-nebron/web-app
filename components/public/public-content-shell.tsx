'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Film,
  Grid3X3,
  Heart,
  Loader2,
  Lock,
  LogIn,
  MessageCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface PublicAuthor {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

interface PublicReel {
  id: string;
  caption: string | null;
  videoUrl: string;
  thumbnailUrl: string | null;
  duration: number;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  createdAt: string | null;
  author: PublicAuthor;
}

interface PublicPost {
  id: string;
  body: string;
  imageUrl: string | null;
  likeCount: number;
  commentCount: number;
  createdAt: string | null;
  author: PublicAuthor;
}

interface PublicProfileResponse {
  profile: {
    userId: string;
    username: string;
    name: string | null;
    bio: string | null;
    avatarUrl: string | null;
    verified: boolean;
    isPrivate: boolean;
    followerCount: number;
    followingCount: number;
    postCount: number;
  };
  posts: Array<{
    id: string;
    body: string;
    imageUrl: string | null;
    likeCount: number;
    commentCount: number;
    createdAt: string | null;
  }>;
  reels: Array<{
    id: string;
    caption: string | null;
    thumbnailUrl: string | null;
    videoUrl: string;
    duration: number;
    viewCount: number;
    likeCount: number;
    commentCount: number;
    createdAt: string | null;
  }>;
}

function getInitials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function formatDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function PublicTopBar({ returnTo }: { returnTo: string }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur px-4">
      <Link href="/explore" className="flex items-center gap-2.5">
        <img
          src="/logo-icon.jpg"
          alt="Nebron"
          className="h-7 w-7 rounded-lg object-cover border border-zinc-800"
        />
        <span className="font-semibold text-sm text-zinc-100 tracking-tight">Nebron</span>
      </Link>
      <Link
        href={`/login?returnTo=${encodeURIComponent(returnTo)}`}
        className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
      >
        <LogIn className="h-3.5 w-3.5" /> Sign In
      </Link>
    </header>
  );
}

function PublicNotFound({ message, returnTo }: { message: string; returnTo: string }) {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <PublicTopBar returnTo={returnTo} />
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-center space-y-3">
          <AlertCircle className="h-9 w-9 text-amber-400 mx-auto" />
          <p className="text-sm font-medium text-zinc-200">{message}</p>
          <p className="text-xs text-zinc-500">
            This content may be deleted or from a private account.
          </p>
          <Link
            href={`/login?returnTo=${encodeURIComponent(returnTo)}`}
            className="inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Sign in to Nebron
          </Link>
        </div>
      </div>
    </div>
  );
}

export function PublicReelView({ id }: { id: string }) {
  const [reel, setReel] = useState<PublicReel | null>(null);
  const [loading, setLoading] = useState(true);
  const returnTo = `/reels/${id}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/core/reels/${encodeURIComponent(id)}/public`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setReel(data);
      })
      .catch(() => {
        if (!cancelled) setReel(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-zinc-400 gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading reel...
      </div>
    );
  }

  if (!reel) {
    return <PublicNotFound message="Reel unavailable" returnTo={returnTo} />;
  }

  const authorName = reel.author.name || reel.author.username;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <PublicTopBar returnTo={returnTo} />
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-[1fr_340px] gap-4 rounded-2xl border border-zinc-800 bg-[#0d0d10] overflow-hidden">
          <div className="bg-black flex items-center justify-center min-h-[380px] max-h-[80vh]">
            <video
              src={reel.videoUrl}
              poster={reel.thumbnailUrl || undefined}
              controls
              playsInline
              loop
              className="h-full max-h-[80vh] w-full object-contain"
            />
          </div>
          <div className="flex flex-col p-4 justify-between gap-4">
            <div className="space-y-4">
              <Link
                href={`/${encodeURIComponent(reel.author.username)}`}
                className="flex items-center gap-3 group"
              >
                {reel.author.avatarUrl ? (
                  <img
                    src={reel.author.avatarUrl}
                    alt={authorName}
                    className="h-10 w-10 rounded-full object-cover border border-zinc-800"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-200">
                    {getInitials(authorName)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-sm font-semibold text-zinc-100 group-hover:underline">
                      {authorName}
                    </span>
                    {reel.author.verified && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" />}
                  </div>
                  <p className="text-xs text-zinc-500">@{reel.author.username}</p>
                </div>
              </Link>

              {reel.caption && (
                <p className="whitespace-pre-wrap break-words text-sm text-zinc-200 leading-relaxed">
                  {reel.caption}
                </p>
              )}

              <div className="flex items-center gap-4 text-xs text-zinc-400 pt-1">
                <span className="inline-flex items-center gap-1">
                  <Heart className="h-4 w-4" /> {reel.likeCount}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="h-4 w-4" /> {reel.commentCount}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-4 w-4" /> {reel.viewCount}
                </span>
              </div>
              {reel.createdAt && (
                <p className="text-[11px] text-zinc-600">{formatDate(reel.createdAt)}</p>
              )}
            </div>

            <Link
              href={`/login?returnTo=${encodeURIComponent(returnTo)}`}
              className="w-full text-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              Sign in to like, comment & follow
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export function PublicPostView({ id }: { id: string }) {
  const [post, setPost] = useState<PublicPost | null>(null);
  const [loading, setLoading] = useState(true);
  const returnTo = `/posts/${id}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/core/posts/${encodeURIComponent(id)}/public`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setPost(data);
      })
      .catch(() => {
        if (!cancelled) setPost(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-zinc-400 gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading post...
      </div>
    );
  }

  if (!post) {
    return <PublicNotFound message="Post unavailable" returnTo={returnTo} />;
  }

  const authorName = post.author.name || post.author.username;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <PublicTopBar returnTo={returnTo} />
      <main className="flex-1 flex items-start justify-center p-4 sm:p-8">
        <article className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-[#0d0d10] p-5 space-y-4">
          <Link
            href={`/${encodeURIComponent(post.author.username)}`}
            className="flex items-center gap-3 group"
          >
            {post.author.avatarUrl ? (
              <img
                src={post.author.avatarUrl}
                alt={authorName}
                className="h-10 w-10 rounded-full object-cover border border-zinc-800"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-200">
                {getInitials(authorName)}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="truncate text-sm font-semibold text-zinc-100 group-hover:underline">
                  {authorName}
                </span>
                {post.author.verified && <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400" />}
              </div>
              <p className="text-xs text-zinc-500">
                @{post.author.username}
                {post.createdAt ? ` · ${formatDate(post.createdAt)}` : ''}
              </p>
            </div>
          </Link>

          {post.body && (
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-zinc-200">
              {post.body}
            </p>
          )}

          {post.imageUrl && (
            <img
              src={post.imageUrl}
              alt="Post image"
              className="w-full max-h-[640px] rounded-xl border border-zinc-800 object-contain bg-black"
            />
          )}

          <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
            <div className="flex items-center gap-4 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <Heart className="h-4 w-4" /> {post.likeCount}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="h-4 w-4" /> {post.commentCount}
              </span>
            </div>
            <Link
              href={`/login?returnTo=${encodeURIComponent(returnTo)}`}
              className="text-xs font-semibold text-indigo-400 hover:underline"
            >
              Sign in to interact →
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}

export function PublicProfileView({ username }: { username: string }) {
  const [data, setData] = useState<PublicProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'posts' | 'reels'>('posts');
  const returnTo = `/${username}`;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/core/profiles/${encodeURIComponent(username)}/public`)
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-zinc-400 gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading profile...
      </div>
    );
  }

  if (!data?.profile) {
    return <PublicNotFound message="Profile not found" returnTo={returnTo} />;
  }

  const { profile, posts, reels } = data;
  const displayName = profile.name || profile.username;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <PublicTopBar returnTo={returnTo} />
      <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
        {/* Profile Header — no activity / online status shown */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={displayName}
              className="h-24 w-24 rounded-full object-cover border border-zinc-800 shrink-0"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-zinc-800 text-xl font-bold text-zinc-200 shrink-0">
              {getInitials(displayName)}
            </div>
          )}
          <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-zinc-100 truncate">{displayName}</h1>
              {profile.verified && <CheckCircle2 className="h-4 w-4 text-indigo-400 shrink-0" />}
            </div>
            <p className="text-sm text-zinc-400">@{profile.username}</p>
            {profile.bio && (
              <p className="whitespace-pre-wrap break-words text-sm text-zinc-300 max-w-xl">
                {profile.bio}
              </p>
            )}
            <div className="flex items-center justify-center sm:justify-start gap-5 text-sm pt-1">
              <span>
                <strong className="text-zinc-100">{profile.followerCount}</strong>{' '}
                <span className="text-zinc-500">followers</span>
              </span>
              <span>
                <strong className="text-zinc-100">{profile.followingCount}</strong>{' '}
                <span className="text-zinc-500">following</span>
              </span>
            </div>
          </div>
          <Link
            href={`/login?returnTo=${encodeURIComponent(returnTo)}`}
            className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
          >
            Follow on Nebron
          </Link>
        </div>

        {profile.isPrivate ? (
          <div className="rounded-2xl border border-zinc-800 bg-[#0d0d10] p-10 text-center space-y-2">
            <Lock className="h-8 w-8 text-zinc-500 mx-auto" />
            <p className="text-sm font-medium text-zinc-200">This account is private</p>
            <p className="text-xs text-zinc-500">
              Sign in and follow @{profile.username} to see their posts and reels.
            </p>
          </div>
        ) : (
          <>
            <div className="flex border-b border-zinc-800 gap-6">
              <button
                type="button"
                onClick={() => setTab('posts')}
                className={cn(
                  'inline-flex items-center gap-1.5 pb-2.5 text-sm font-medium border-b-2 transition-colors',
                  tab === 'posts'
                    ? 'border-indigo-500 text-zinc-100'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                )}
              >
                <Grid3X3 className="h-4 w-4" /> Posts ({posts.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('reels')}
                className={cn(
                  'inline-flex items-center gap-1.5 pb-2.5 text-sm font-medium border-b-2 transition-colors',
                  tab === 'reels'
                    ? 'border-indigo-500 text-zinc-100'
                    : 'border-transparent text-zinc-500 hover:text-zinc-300'
                )}
              >
                <Film className="h-4 w-4" /> Reels ({reels.length})
              </button>
            </div>

            {tab === 'posts' ? (
              posts.length === 0 ? (
                <p className="text-center text-sm text-zinc-500 py-10">No posts yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {posts.map((p) => (
                    <Link
                      key={p.id}
                      href={`/posts/${p.id}`}
                      className="group rounded-xl border border-zinc-800 bg-[#0d0d10] overflow-hidden hover:border-zinc-700 transition-colors flex flex-col"
                    >
                      {p.imageUrl && (
                        <img
                          src={p.imageUrl}
                          alt=""
                          className="h-48 w-full object-cover bg-black"
                        />
                      )}
                      <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                        <p className="text-xs text-zinc-200 line-clamp-3">
                          {p.body || 'View post'}
                        </p>
                        <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="h-3 w-3" /> {p.likeCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="h-3 w-3" /> {p.commentCount}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )
            ) : reels.length === 0 ? (
              <p className="text-center text-sm text-zinc-500 py-10">No reels yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {reels.map((r) => (
                  <Link
                    key={r.id}
                    href={`/reels/${r.id}`}
                    className="group relative aspect-[9/16] rounded-xl overflow-hidden border border-zinc-800 bg-black"
                  >
                    {r.thumbnailUrl ? (
                      <img
                        src={r.thumbnailUrl}
                        alt={r.caption || 'Reel'}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-zinc-600">
                        <Film className="h-8 w-8" />
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 text-[11px] text-white flex items-center gap-1">
                      <Eye className="h-3 w-3" /> {r.viewCount}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
