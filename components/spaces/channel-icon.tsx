'use client';

import React, { useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { far } from '@fortawesome/free-regular-svg-icons';
import { fab } from '@fortawesome/free-brands-svg-icons';
import { Hash, Megaphone, MessageSquareText, RotateCcw, Search, Volume2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { SpaceChannelKind } from '@/lib/spaces-api';

export const CHANNEL_ICON_COLORS = [
  '#a1a1aa',
  '#f4f4f5',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#eab308',
  '#22c55e',
  '#10b981',
  '#14b8a6',
  '#06b6d4',
  '#3b82f6',
] as const;

export interface ChannelIconEntry {
  key: string; // e.g. "fas:heart", "far:star", "fab:github"
  name: string; // e.g. "heart"
  style: 'solid' | 'outline' | 'brands';
  def: IconDefinition;
}

let cachedAllIcons: ChannelIconEntry[] | null = null;
let cachedIconMap: Map<string, IconDefinition> | null = null;

function buildIconRegistry(): {
  all: ChannelIconEntry[];
  map: Map<string, IconDefinition>;
} {
  if (cachedAllIcons && cachedIconMap) {
    return { all: cachedAllIcons, map: cachedIconMap };
  }

  const all: ChannelIconEntry[] = [];
  const map = new Map<string, IconDefinition>();
  const seen = new Set<string>();

  const registerPack = (
    pack: Record<string, unknown>,
    prefix: 'fas' | 'far' | 'fab',
    style: 'solid' | 'outline' | 'brands'
  ) => {
    for (const raw of Object.values(pack)) {
      if (!raw || typeof raw !== 'object') continue;
      const def = raw as IconDefinition;
      if (!def.iconName || !def.prefix || !Array.isArray(def.icon)) continue;
      const key = `${prefix}:${def.iconName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      map.set(key, def);
      all.push({
        key,
        name: def.iconName,
        style,
        def,
      });
    }
  };

  registerPack(fas as unknown as Record<string, unknown>, 'fas', 'solid');
  registerPack(far as unknown as Record<string, unknown>, 'far', 'outline');
  registerPack(fab as unknown as Record<string, unknown>, 'fab', 'brands');

  cachedAllIcons = all;
  cachedIconMap = map;
  return { all, map };
}

export function resolveChannelIconDef(iconKey?: string | null): IconDefinition | null {
  if (!iconKey) return null;
  const { map } = buildIconRegistry();
  if (map.has(iconKey)) return map.get(iconKey)!;
  // Support bare icon names if saved without prefix
  if (!iconKey.includes(':')) {
    return (
      map.get(`fas:${iconKey}`) ??
      map.get(`far:${iconKey}`) ??
      map.get(`fab:${iconKey}`) ??
      null
    );
  }
  return null;
}

export function ChannelIcon({
  icon,
  iconColor,
  kind,
  isVoiceActive,
  className,
}: {
  icon?: string | null;
  iconColor?: string | null;
  kind: SpaceChannelKind;
  isVoiceActive?: boolean;
  className?: string;
}) {
  const def = resolveChannelIconDef(icon);
  if (def) {
    return (
      <FontAwesomeIcon
        icon={def}
        className={cn('w-4 h-4 shrink-0', className)}
        style={iconColor ? { color: iconColor } : undefined}
      />
    );
  }

  if (kind === 'announcement') {
    return (
      <Megaphone
        className={cn('w-4 h-4 shrink-0 text-amber-500', className)}
        style={iconColor ? { color: iconColor } : undefined}
      />
    );
  }
  if (kind === 'forum') {
    return (
      <MessageSquareText
        className={cn('w-4 h-4 shrink-0 text-sky-500', className)}
        style={iconColor ? { color: iconColor } : undefined}
      />
    );
  }
  if (kind === 'text') {
    return (
      <Hash
        className={cn('w-4 h-4 shrink-0 text-muted-foreground', className)}
        style={iconColor ? { color: iconColor } : undefined}
      />
    );
  }
  return (
    <Volume2
      className={cn(
        'w-4 h-4 shrink-0',
        isVoiceActive ? 'text-emerald-500' : 'text-muted-foreground',
        className
      )}
      style={iconColor ? { color: iconColor } : undefined}
    />
  );
}

type StyleFilter = 'all' | 'solid' | 'outline' | 'brands';

export function ChannelIconPicker({
  icon,
  iconColor,
  kind,
  onChange,
}: {
  icon: string | null;
  iconColor: string | null;
  kind: SpaceChannelKind;
  onChange: (next: { icon: string | null; iconColor: string | null }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [styleFilter, setStyleFilter] = useState<StyleFilter>('all');
  const [limit, setLimit] = useState(96);

  const { all } = useMemo(() => buildIconRegistry(), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/\s+/g, '-');
    return all.filter((entry) => {
      if (styleFilter !== 'all' && entry.style !== styleFilter) return false;
      if (q && !entry.name.includes(q)) return false;
      return true;
    });
  }, [all, search, styleFilter]);

  const visible = filtered.slice(0, limit);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-11 w-11 rounded-xl border border-border bg-muted/40 hover:bg-muted flex items-center justify-center shrink-0 transition-colors"
          title="Choose channel icon"
        >
          <ChannelIcon icon={icon} iconColor={iconColor} kind={kind} className="w-5 h-5" />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="text-xs font-medium text-foreground hover:text-primary transition-colors"
            >
              {open ? 'Hide icon library' : icon ? 'Change icon & color' : 'Customize icon & color'}
            </button>
            {(icon || iconColor) && (
              <button
                type="button"
                onClick={() => onChange({ icon: null, iconColor: null })}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground truncate">
            {icon ? icon.split(':')[1] : 'Default channel symbol'}
            {iconColor ? ` · ${iconColor}` : ''}
          </p>
        </div>
      </div>

      {open && (
        <div className="rounded-xl border border-border bg-background/95 p-3 space-y-3">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setLimit(96);
              }}
              placeholder="Search icons (e.g. fire, game, music, star)..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          {/* Style filter tabs */}
          <div className="flex items-center gap-1.5">
            {(['all', 'solid', 'outline', 'brands'] as StyleFilter[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStyleFilter(s);
                  setLimit(96);
                }}
                className={cn(
                  'px-2.5 py-1 rounded-full text-[11px] font-medium capitalize transition-colors',
                  styleFilter === s
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                )}
              >
                {s}
              </button>
            ))}
            <span className="ml-auto text-[10px] text-muted-foreground">
              {filtered.length} icons
            </span>
          </div>

          {/* Color Picker */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CHANNEL_ICON_COLORS.map((hex) => {
              const selected = (iconColor || '').toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange({ icon, iconColor: hex })}
                  aria-label={`Color ${hex}`}
                  className={cn(
                    'w-5 h-5 rounded-full transition-transform',
                    selected ? 'ring-2 ring-offset-2 ring-offset-background ring-white scale-110' : 'hover:scale-110'
                  )}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
            <label
              className="relative w-5 h-5 rounded-full border border-dashed border-muted-foreground/60 overflow-hidden cursor-pointer flex items-center justify-center text-[9px] text-muted-foreground"
              title="Custom color"
            >
              +
              <input
                type="color"
                value={iconColor || '#6366f1'}
                onChange={(e) => onChange({ icon, iconColor: e.target.value })}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>
          </div>

          {/* Icon Grid */}
          <div className="max-h-56 overflow-y-auto grid grid-cols-8 gap-1 pr-1">
            {visible.map((entry) => {
              const active = icon === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  title={entry.name}
                  onClick={() => onChange({ icon: entry.key, iconColor })}
                  className={cn(
                    'h-9 w-full rounded-lg flex items-center justify-center transition-colors',
                    active
                      ? 'bg-primary/20 ring-1 ring-primary'
                      : 'hover:bg-muted/80'
                  )}
                >
                  <FontAwesomeIcon
                    icon={entry.def}
                    className="w-4 h-4"
                    style={{ color: iconColor || (active ? '#818cf8' : undefined) }}
                  />
                </button>
              );
            })}
            {visible.length === 0 && (
              <div className="col-span-8 py-6 text-center text-xs text-muted-foreground">
                No icons match &ldquo;{search}&rdquo;.
              </div>
            )}
          </div>

          {filtered.length > visible.length && (
            <button
              type="button"
              onClick={() => setLimit((prev) => prev + 120)}
              className="w-full py-1.5 rounded-lg bg-muted/50 hover:bg-muted text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Show more ({filtered.length - visible.length} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
