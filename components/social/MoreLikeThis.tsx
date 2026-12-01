'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSimilarContent } from '@/hooks/use-recommendations';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { normalizeStorageUrl } from '@/lib/utils';
import { Film, Sparkles } from 'lucide-react';

interface MoreLikeThisProps {
  contentType: 'post' | 'reel';
  contentId: string;
}

export function MoreLikeThis({ contentType, contentId }: MoreLikeThisProps) {
  const { items, isLoading } = useSimilarContent(contentType, contentId, 6);

  if (isLoading || items.length === 0) {
    return null;
  }

  return (
    <section
      className="border rounded-xl bg-card text-card-foreground p-4 space-y-3 shadow-sm"
      data-testid="more-like-this-section"
    >
      <div>
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles className="w-4 h-4 text-primary" />
          <h3>More like this</h3>
        </div>
        <p className="text-xs text-muted-foreground">Based on this content</p>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1">
        {items.map((item) => {
          const c = item.content;
          const href = item.contentType === 'reel' ? `/reels/${c.id}` : `/posts/${c.id}`;
          const previewText = (c.body || c.caption || 'View content').split('\n')[0];
          const authorName = c.author?.name || c.author?.username || 'User';
          const initials = authorName.slice(0, 2).toUpperCase();
          const thumb = c.thumbnailUrl || c.imageUrl;

          return (
            <Link
              key={`${item.contentType}-${c.id}`}
              href={href}
              data-testid={`similar-card-${c.id}`}
              className="w-56 shrink-0 rounded-lg border bg-background/60 p-3 hover:border-primary/40 transition-colors flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-2">
                {item.contentType === 'reel' && (
                  <div className="relative h-28 w-full overflow-hidden rounded-md bg-muted flex items-center justify-center">
                    {thumb ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={normalizeStorageUrl(thumb)}
                        alt={previewText}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Film className="w-6 h-6 text-muted-foreground" />
                    )}
                  </div>
                )}
                <p className="text-xs font-medium text-foreground line-clamp-2 leading-relaxed">
                  {previewText}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1 border-t border-border/40">
                <Avatar className="w-5 h-5 shrink-0">
                  <AvatarImage
                    src={c.author?.avatarUrl ? normalizeStorageUrl(c.author.avatarUrl) : undefined}
                    alt={authorName}
                  />
                  <AvatarFallback className="text-[9px]">{initials}</AvatarFallback>
                </Avatar>
                <span className="text-[11px] text-muted-foreground truncate">{authorName}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
