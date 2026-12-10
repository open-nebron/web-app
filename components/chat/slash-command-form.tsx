'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Hash, Loader2, Play, Search, Shield, Terminal, User, X } from 'lucide-react';
import {
  requestCommandAutocomplete,
  type BotCommandItem,
  type BotCommandOptionChoice,
  type BotCommandOptionItem,
} from '@/lib/bot-interactions-api';
import { spacesApi, type SpaceMember } from '@/lib/spaces-api';
import { cn } from '@/lib/utils';

function normalizeOptionType(type?: string): string {
  return String(type || 'STRING').toUpperCase();
}

export function coerceSlashOptions(
  command: BotCommandItem,
  values: Record<string, string>
): { ok: true; options: Record<string, unknown> } | { ok: false; title: string; description: string } {
  const options: Record<string, unknown> = {};
  for (const opt of command.options || []) {
    const rawVal = (values[opt.name] ?? '').trim();
    const kind = normalizeOptionType(opt.type);
    if (!rawVal) {
      if (opt.required) {
        return {
          ok: false,
          title: 'Missing command option',
          description: `Option "${opt.name}" is required`,
        };
      }
      continue;
    }
    if (kind === 'INTEGER') {
      if (!/^-?\d+$/.test(rawVal)) {
        return {
          ok: false,
          title: 'Invalid integer',
          description: `Option "${opt.name}" expects a whole number`,
        };
      }
      options[opt.name] = Number.parseInt(rawVal, 10);
    } else if (kind === 'NUMBER') {
      const parsed = Number(rawVal);
      if (Number.isNaN(parsed)) {
        return {
          ok: false,
          title: 'Invalid number',
          description: `Option "${opt.name}" expects a numeric value`,
        };
      }
      options[opt.name] = parsed;
    } else if (kind === 'BOOLEAN') {
      options[opt.name] = rawVal === 'true';
    } else {
      options[opt.name] = rawVal;
    }
  }
  return { ok: true, options };
}

export function areRequiredOptionsFilled(
  command: BotCommandItem,
  values: Record<string, string>
): boolean {
  for (const opt of command.options || []) {
    if (!opt.required) continue;
    const rawVal = (values[opt.name] ?? '').trim();
    if (!rawVal) return false;
    const kind = normalizeOptionType(opt.type);
    if (kind === 'INTEGER' && !/^-?\d+$/.test(rawVal)) return false;
    if (kind === 'NUMBER' && (Number.isNaN(Number(rawVal)) || rawVal === '-' || rawVal === '.')) {
      return false;
    }
  }
  return true;
}

interface SlashCommandFormProps {
  command: BotCommandItem;
  conversationId: string;
  spaceId?: string | null;
  values: Record<string, string>;
  onChangeValue: (name: string, value: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
  submitting?: boolean;
}

export function SlashCommandForm({
  command,
  conversationId,
  spaceId,
  values,
  onChangeValue,
  onCancel,
  onSubmit,
  submitting = false,
}: SlashCommandFormProps) {
  const needsMembers = useMemo(
    () => (command.options || []).some((o) => normalizeOptionType(o.type) === 'USER'),
    [command.options]
  );
  const needsSpaceDetail = useMemo(
    () =>
      (command.options || []).some((o) => {
        const t = normalizeOptionType(o.type);
        return t === 'CHANNEL' || t === 'ROLE';
      }),
    [command.options]
  );

  const membersQuery = useQuery({
    queryKey: ['slash-space-members', spaceId],
    queryFn: () => spacesApi.listMembers(spaceId!, { limit: 100 }),
    enabled: Boolean(spaceId && needsMembers),
    staleTime: 30_000,
  });

  const spaceDetailQuery = useQuery({
    queryKey: ['slash-space-detail', spaceId],
    queryFn: () => spacesApi.getSpaceDetail(spaceId!),
    enabled: Boolean(spaceId && needsSpaceDetail),
    staleTime: 30_000,
  });

  const members = useMemo(
    () => membersQuery.data?.members || membersQuery.data?.data || [],
    [membersQuery.data]
  );
  const textChannels = useMemo(
    () => (spaceDetailQuery.data?.channels || []).filter((c) => c.kind === 'text'),
    [spaceDetailQuery.data]
  );
  const roles = useMemo(() => spaceDetailQuery.data?.roles || [], [spaceDetailQuery.data]);
  const canRun = !submitting && areRequiredOptionsFilled(command, values);

  return (
    <div
      className="mb-1.5 rounded-xl border bg-muted/40 px-3 py-2.5 space-y-2"
      data-testid="slash-command-form"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-foreground">
          <Terminal className="w-3.5 h-3.5 text-indigo-500" />
          <span>/{command.name}</span>
          <span className="text-muted-foreground font-normal">by {command.botName}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canRun}
            onClick={onSubmit}
            data-testid="slash-run-button"
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors',
              canRun
                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'bg-muted text-muted-foreground cursor-not-allowed'
            )}
          >
            {submitting ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Play className="w-3 h-3" />
            )}
            <span>Run</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Cancel slash command"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {command.options && command.options.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {command.options.map((opt) => (
            <SlashOptionField
              key={opt.name}
              opt={opt}
              command={command}
              conversationId={conversationId}
              value={values[opt.name] ?? ''}
              allValues={values}
              onChange={(val) => onChangeValue(opt.name, val)}
              onSubmit={onSubmit}
              canRun={canRun}
              members={members}
              membersLoading={membersQuery.isLoading}
              textChannels={textChannels}
              roles={roles}
              hasSpaceContext={Boolean(spaceId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface SlashOptionFieldProps {
  opt: BotCommandOptionItem;
  command: BotCommandItem;
  conversationId: string;
  value: string;
  allValues: Record<string, string>;
  onChange: (val: string) => void;
  onSubmit: () => void;
  canRun: boolean;
  members: SpaceMember[];
  membersLoading: boolean;
  textChannels: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string }>;
  hasSpaceContext: boolean;
}

function SlashOptionField({
  opt,
  command,
  conversationId,
  value,
  allValues,
  onChange,
  onSubmit,
  canRun,
  members,
  membersLoading,
  textChannels,
  roles,
  hasSpaceContext,
}: SlashOptionFieldProps) {
  const kind = normalizeOptionType(opt.type);
  const labelSuffix = kind.toLowerCase();

  if (kind === 'BOOLEAN') {
    const isTrue = value === 'true';
    return (
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-medium text-muted-foreground">
          {opt.name} ({labelSuffix})
          {opt.required ? ' *' : ''}
        </label>
        <div className="flex items-center justify-between h-8 rounded-md border border-border bg-background px-2.5">
          <span className="text-xs text-foreground">
            {value === '' ? 'Unset' : isTrue ? 'True' : 'False'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isTrue}
            aria-label={opt.name}
            data-testid={`slash-opt-${opt.name}`}
            onClick={() => onChange(isTrue ? 'false' : 'true')}
            className={cn(
              'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors',
              isTrue ? 'bg-indigo-600' : 'bg-muted-foreground/30'
            )}
          >
            <span
              className={cn(
                'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition',
                isTrue ? 'translate-x-4' : 'translate-x-0'
              )}
            />
          </button>
        </div>
      </div>
    );
  }

  if (kind === 'USER') {
    return (
      <UserOptionPicker
        opt={opt}
        value={value}
        onChange={onChange}
        members={members}
        loading={membersLoading}
        hasSpaceContext={hasSpaceContext}
      />
    );
  }

  if (kind === 'CHANNEL') {
    return (
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-medium text-muted-foreground">
          {opt.name} ({labelSuffix})
          {opt.required ? ' *' : ''}
        </label>
        <div className="relative">
          <Hash className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-2.5 pointer-events-none" />
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            data-testid={`slash-opt-${opt.name}`}
            className="w-full h-8 rounded-md border border-border bg-background pl-7 pr-6 text-xs"
          >
            <option value="">
              {hasSpaceContext ? 'Select a channel...' : 'No space channels'}
            </option>
            {textChannels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                #{ch.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  if (kind === 'ROLE') {
    return (
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-medium text-muted-foreground">
          {opt.name} ({labelSuffix})
          {opt.required ? ' *' : ''}
        </label>
        <div className="relative">
          <Shield className="w-3.5 h-3.5 text-muted-foreground absolute left-2 top-2.5 pointer-events-none" />
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            data-testid={`slash-opt-${opt.name}`}
            className="w-full h-8 rounded-md border border-border bg-background pl-7 pr-6 text-xs"
          >
            <option value="">{hasSpaceContext ? 'Select a role...' : 'No space roles'}</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    );
  }

  if (Array.isArray(opt.choices) && opt.choices.length > 0) {
    return (
      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-medium text-muted-foreground">
          {opt.name} ({labelSuffix})
          {opt.required ? ' *' : ''}
        </label>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`slash-opt-${opt.name}`}
          className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
        >
          <option value="">Select {opt.name}...</option>
          {opt.choices.map((c) => (
            <option key={String(c.value)} value={String(c.value)}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (opt.autocomplete) {
    return (
      <AutocompleteOptionInput
        opt={opt}
        command={command}
        conversationId={conversationId}
        value={value}
        allValues={allValues}
        onChange={onChange}
        onSubmit={onSubmit}
        canRun={canRun}
      />
    );
  }

  const isNumeric = kind === 'INTEGER' || kind === 'NUMBER';
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-medium text-muted-foreground">
        {opt.name} ({kind === 'INTEGER' ? 'int' : labelSuffix})
        {opt.required ? ' *' : ''}
      </label>
      <input
        type="text"
        inputMode={kind === 'INTEGER' ? 'numeric' : kind === 'NUMBER' ? 'decimal' : 'text'}
        value={value}
        data-testid={`slash-opt-${opt.name}`}
        onChange={(e) => {
          const next = e.target.value;
          if (kind === 'INTEGER') {
            if (next === '' || /^-?\d*$/.test(next)) onChange(next);
            return;
          }
          if (kind === 'NUMBER') {
            if (next === '' || /^-?\d*\.?\d*$/.test(next)) onChange(next);
            return;
          }
          onChange(next);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && canRun) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder={isNumeric ? '0' : opt.description}
        className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
      />
    </div>
  );
}

function UserOptionPicker({
  opt,
  value,
  onChange,
  members,
  loading,
  hasSpaceContext,
}: {
  opt: BotCommandOptionItem;
  value: string;
  onChange: (val: string) => void;
  members: SpaceMember[];
  loading: boolean;
  hasSpaceContext: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const selectedMember = useMemo(
    () => members.find((m) => m.userId === value),
    [members, value]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members.slice(0, 25);
    return members
      .filter((m) => {
        const name = (m.nickname || m.name || '').toLowerCase();
        const uname = (m.username || '').toLowerCase();
        return (
          name.includes(q) ||
          uname.includes(q) ||
          m.userId.toLowerCase().includes(q)
        );
      })
      .slice(0, 25);
  }, [members, search]);

  return (
    <div ref={containerRef} className="flex flex-col gap-1 relative">
      <label className="text-[10px] font-medium text-muted-foreground">
        {opt.name} (user){opt.required ? ' *' : ''}
      </label>
      <button
        type="button"
        data-testid={`slash-opt-${opt.name}`}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs flex items-center justify-between gap-1.5 text-left"
      >
        <span className="flex items-center gap-1.5 truncate">
          <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {selectedMember
              ? `${selectedMember.nickname || selectedMember.name || selectedMember.username || selectedMember.userId}${
                  selectedMember.username ? ` (@${selectedMember.username})` : ''
                }`
              : value || (hasSpaceContext ? 'Select member...' : 'Enter or select user')}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 bottom-full mb-1 z-40 rounded-lg border bg-popover shadow-lg p-1.5 space-y-1"
          data-testid={`slash-user-dropdown-${opt.name}`}
        >
          <div className="relative">
            <Search className="w-3 h-3 text-muted-foreground absolute left-2 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search space members..."
              data-testid={`slash-user-search-${opt.name}`}
              autoFocus
              className="w-full h-7 rounded border border-border bg-background pl-6 pr-2 text-xs"
            />
          </div>
          <div className="max-h-40 overflow-y-auto space-y-0.5">
            {loading ? (
              <div className="px-2 py-2 text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Loading members...</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-2 py-2 text-[11px] text-muted-foreground">
                No matching members
              </div>
            ) : (
              filtered.map((m) => (
                <button
                  key={m.userId}
                  type="button"
                  data-testid={`slash-user-item-${m.userId}`}
                  onClick={() => {
                    onChange(m.userId);
                    setOpen(false);
                    setSearch('');
                  }}
                  className={cn(
                    'w-full px-2 py-1.5 rounded text-left text-xs flex items-center justify-between gap-2 hover:bg-muted',
                    value === m.userId && 'bg-indigo-500/10 text-indigo-600 font-medium'
                  )}
                >
                  <span className="truncate">
                    {m.nickname || m.name || m.username || m.userId}
                  </span>
                  {m.username && (
                    <span className="text-[10px] text-muted-foreground shrink-0">
                      @{m.username}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AutocompleteOptionInput({
  opt,
  command,
  conversationId,
  value,
  allValues,
  onChange,
  onSubmit,
  canRun,
}: {
  opt: BotCommandOptionItem;
  command: BotCommandItem;
  conversationId: string;
  value: string;
  allValues: Record<string, string>;
  onChange: (val: string) => void;
  onSubmit: () => void;
  canRun: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<BotCommandOptionChoice[]>([]);

  useEffect(() => {
    if (!focused) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      const choices = await requestCommandAutocomplete({
        botId: command.botId,
        conversationId,
        commandId: command.id,
        commandName: command.name,
        focusedOption: opt.name,
        focusedValue: value,
        options: allValues,
      });
      if (!cancelled) {
        setSuggestions(choices);
        setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [focused, value, command.botId, command.id, command.name, conversationId, opt.name, allValues]);

  return (
    <div className="flex flex-col gap-1 relative">
      <label className="text-[10px] font-medium text-muted-foreground">
        {opt.name} (autocomplete){opt.required ? ' *' : ''}
      </label>
      <input
        type="text"
        value={value}
        data-testid={`slash-opt-${opt.name}`}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && canRun) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder={opt.description || 'Type to search...'}
        className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
      />
      {focused && (loading || suggestions.length > 0) && (
        <div
          className="absolute left-0 right-0 bottom-full mb-1 z-40 rounded-lg border bg-popover shadow-lg max-h-40 overflow-y-auto p-1 space-y-0.5"
          data-testid={`slash-autocomplete-dropdown-${opt.name}`}
        >
          {loading && suggestions.length === 0 ? (
            <div className="px-2 py-1.5 text-[11px] text-muted-foreground flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Fetching suggestions...</span>
            </div>
          ) : (
            suggestions.map((s) => (
              <button
                key={String(s.value)}
                type="button"
                data-testid={`slash-autocomplete-item-${String(s.value)}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(String(s.value));
                  setFocused(false);
                }}
                className="w-full px-2 py-1.5 rounded text-left text-xs hover:bg-muted flex items-center justify-between gap-2"
              >
                <span className="truncate">{s.name}</span>
                {String(s.value) !== s.name && (
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {String(s.value)}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
