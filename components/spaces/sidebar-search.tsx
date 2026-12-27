'use client';

import { Search, X } from 'lucide-react';

interface SidebarSearchProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function SidebarSearch({ label, value, onChange }: SidebarSearchProps) {
  return (
    <div className="flex items-center gap-2 h-9 px-3 rounded-xl bg-foreground/[0.055] text-muted-foreground focus-within:bg-foreground/10">
      <Search className="size-3.5 shrink-0" />
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            onChange('');
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
      />
      {value && (
        <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange('')}>
          <X className="size-4 hover:text-foreground" />
        </button>
      )}
    </div>
  );
}
