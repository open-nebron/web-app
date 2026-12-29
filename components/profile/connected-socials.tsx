'use client';
import { Gamepad2, Music2 } from 'lucide-react';

import * as React from 'react';
import { BadgeCheck, ExternalLink, Github, Globe, Linkedin, Youtube } from 'lucide-react';
import { formatSocialCount, SOCIAL_PROVIDER_META } from '@/lib/connections-api';
import type { ConnectedSocialAccount, SocialConnectionProvider } from '@/lib/types';

function ProviderIcon({ provider, className }: { provider: SocialConnectionProvider; className?: string }) {
  if (provider === 'spotify') return <Music2 className={className} />;
  if (provider === 'steam') return <Gamepad2 className={className} />;
  if (provider === 'youtube') return <Youtube className={className} />;
  if (provider === 'github') return <Github className={className} />;
  if (provider === 'linkedin') return <Linkedin className={className} />;
  if (provider === 'x') {
    return (
      <span className={`font-bold text-[11px] leading-none inline-flex items-center justify-center ${className ?? ''}`}>
        𝕏
      </span>
    );
  }
  return <Globe className={className} />;
}

export function ConnectedSocials({ accounts }: { accounts?: ConnectedSocialAccount[] }) {
  if (!accounts || accounts.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 mt-3" data-testid="profile-connected-socials">
      {accounts.map((acc) => {
        const meta = SOCIAL_PROVIDER_META[acc.provider];
        const formatted = formatSocialCount(acc.count);
        const safeUrl =
          acc.profileUrl && /^https?:\/\//i.test(acc.profileUrl) ? acc.profileUrl : null;
        const handle = acc.username.startsWith('@') ? acc.username : `@${acc.username}`;

        const inner = (
          <>
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded-full shrink-0"
              style={{ backgroundColor: `${meta.accent}22`, color: meta.accent }}
            >
              <ProviderIcon provider={acc.provider} className="h-3.5 w-3.5" />
            </span>
            <span className="font-medium text-foreground truncate max-w-[140px]">
              {handle}
            </span>
            {acc.verified ? (
              <BadgeCheck className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-label="Verified connection" />
            ) : null}
            {formatted ? (
              <span className="text-[11px] text-muted-foreground font-mono">
                {formatted} {acc.countLabel === 'subscribers' ? 'subs' : acc.countLabel === 'connections' ? 'conn' : 'followers'}
              </span>
            ) : null}
            {safeUrl ? (
              <ExternalLink className="h-3 w-3 text-muted-foreground/70 shrink-0" />
            ) : null}
          </>
        );

        const cls =
          'inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-muted/40 hover:bg-muted/80 px-2.5 py-1 text-xs transition-colors';

        if (safeUrl) {
          return (
            <a
              key={`${acc.provider}-${acc.externalId}`}
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cls}
              title={`${meta.label}: ${acc.name || handle}`}
            >
              {inner}
            </a>
          );
        }

        return (
          <span
            key={`${acc.provider}-${acc.externalId}`}
            className={cls}
            title={`${meta.label}: ${acc.name || handle}`}
          >
            {inner}
          </span>
        );
      })}
    </div>
  );
}
