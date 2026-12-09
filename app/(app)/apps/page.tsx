'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bot, CheckCircle2, Search, Sparkles, ShieldAlert, ArrowRight } from 'lucide-react';
import {
  listDirectoryApps,
  type DirectoryAppItem,
} from '@/lib/bot-interactions-api';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

const CATEGORIES = ['All', 'Moderation', 'Games', 'Utility', 'AI'];

export default function AppDirectoryPage() {
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState('All');
  const [featuredApps, setFeaturedApps] = React.useState<DirectoryAppItem[]>([]);
  const [apps, setApps] = React.useState<DirectoryAppItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    listDirectoryApps({ featured: true, limit: 8 })
      .then((res) => {
        if (active) setFeaturedApps(res.apps || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      listDirectoryApps({
        q: query.trim() || undefined,
        category: category === 'All' ? undefined : category,
        limit: 36,
      })
        .then((res) => {
          if (!active) return;
          setApps(res.apps || []);
          setTotal(res.total ?? 0);
        })
        .catch(() => {
          if (active) setApps([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, category]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="w-6 h-6 text-indigo-500" />
            <h1 className="text-2xl font-bold tracking-tight">Nebron App Directory</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Discover verified bots for your Spaces and delegated User Apps for your account.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bots and apps..."
            className="pl-9"
          />
        </div>
      </div>

      {featuredApps.length > 0 && !query.trim() && category === 'All' && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Featured Apps
            </h2>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
            {featuredApps.map((app) => (
              <Link
                key={`featured-${app.id}`}
                href={`/apps/${encodeURIComponent(app.id)}`}
                className="min-w-[270px] max-w-[290px] shrink-0 snap-start rounded-xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 via-card to-card p-4 hover:border-indigo-500/60 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center overflow-hidden shrink-0">
                    {app.avatarUrl ? (
                      <img src={app.avatarUrl} alt={app.name} className="w-full h-full object-cover" />
                    ) : (
                      <Bot className="w-5 h-5 text-indigo-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-sm truncate">{app.name}</span>
                      {app.isVerified && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    </div>
                    <Badge variant="secondary" className="text-[10px] mt-0.5">
                      {app.category}
                    </Badge>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-3 min-h-[32px]">
                  {app.description || 'Nebron bot integration'}
                </p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{app.installCount} installs</span>
                  <span className="inline-flex items-center gap-1 text-indigo-500 font-medium">
                    Inspect <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  category === cat
                    ? 'bg-indigo-600 text-white'
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            {total} {total === 1 ? 'app' : 'apps'} available
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-36 rounded-xl border border-border bg-card/50 animate-pulse" />
            ))}
          </div>
        ) : apps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
            No public apps matched your search or category filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {apps.map((app) => (
              <Link
                key={app.id}
                href={`/apps/${encodeURIComponent(app.id)}`}
                className="rounded-xl border border-border bg-card p-4 hover:border-indigo-500/50 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center overflow-hidden shrink-0">
                      {app.avatarUrl ? (
                        <img src={app.avatarUrl} alt={app.name} className="w-full h-full object-cover" />
                      ) : (
                        <Bot className="w-5 h-5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm truncate">{app.name}</span>
                        {app.isVerified ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Badge variant="outline" className="text-[10px]">
                          {app.category}
                        </Badge>
                        {app.user_app_scopes.length > 0 && (
                          <Badge variant="secondary" className="text-[10px]">
                            User App
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {app.description || 'No description provided.'}
                  </p>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border/60">
                  <span>{app.installCount} installs</span>
                  <span className="font-medium text-indigo-500">Open Profile</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
