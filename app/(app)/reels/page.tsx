'use client';

import * as React from 'react';
import { Plus, Film } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReelsFeed, type ReelsFeedTab } from '@/components/reels/reels-feed';
import { ReelUploader } from '@/components/reels/reel-uploader';
import { cn } from '@/lib/utils';

const REELS_TAB_STORAGE_KEY = 'nebron:reels_tab';

export default function ReelsPage() {
  const [uploaderOpen, setUploaderOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<ReelsFeedTab>('for_you');

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(REELS_TAB_STORAGE_KEY);
      if (saved === 'for_you' || saved === 'following') {
        setActiveTab(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSelectTab = (tab: ReelsFeedTab) => {
    setActiveTab(tab);
    try {
      localStorage.setItem(REELS_TAB_STORAGE_KEY, tab);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative h-full w-full bg-zinc-950 text-white overflow-hidden">
      {/* Top floating header */}
      <div className="absolute top-3 left-4 right-4 z-30 flex items-center justify-between gap-2 pointer-events-none">
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-sm border border-white/10 pointer-events-auto">
          <Film className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold">Reels</span>
        </div>

        {/* For you / Following tabs */}
        <div
          role="tablist"
          aria-label="Reels feed filter"
          className="pointer-events-auto inline-flex items-center rounded-full bg-black/55 backdrop-blur-sm border border-white/15 p-0.5 text-xs shrink-0"
        >
          {(
            [
              { key: 'for_you', label: 'For you' },
              { key: 'following', label: 'Following' },
            ] as const
          ).map(({ key, label }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`reels-tab-${key}`}
                onClick={() => handleSelectTab(key)}
                className={cn(
                  'whitespace-nowrap px-3 py-1 rounded-full font-medium transition-colors',
                  active
                    ? 'bg-white text-black'
                    : 'text-white/75 hover:text-white'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        <Button
          size="sm"
          onClick={() => setUploaderOpen(true)}
          data-testid="upload-reel-btn"
          className="pointer-events-auto rounded-full shadow-lg gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Upload Reel</span>
          <span className="sm:hidden">Upload</span>
        </Button>
      </div>

      <ReelsFeed activeTab={activeTab} onOpenUploader={() => setUploaderOpen(true)} />

      <ReelUploader open={uploaderOpen} onOpenChange={setUploaderOpen} />
    </div>
  );
}
