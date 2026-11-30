'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type VerifiedBadgeSize = 'sm' | 'md' | 'lg';

const SIZE_MAP: Record<VerifiedBadgeSize, number> = {
  sm: 12,
  md: 16,
  lg: 20,
};

export interface VerifiedBadgeProps {
  verified?: boolean | null;
  category?: string | null;
  size?: VerifiedBadgeSize;
  className?: string;
}

function formatCategoryLabel(category?: string | null): string {
  if (!category) return 'Verified';
  return `Verified ${category.replace(/_/g, ' ')}`;
}

/**
 * Blue checkmark SVG badge for verified Nebron accounts.
 */
export function VerifiedBadge({
  verified,
  category,
  size = 'md',
  className,
}: VerifiedBadgeProps) {
  if (!verified) return null;

  const px = SIZE_MAP[size];
  const tooltip = formatCategoryLabel(category);

  return (
    <span
      className={cn('inline-flex shrink-0 items-center align-middle', className)}
      title={tooltip}
      aria-label="Verified"
      role="img"
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .494.083.964.237 1.4-1.272.65-2.147 2.018-2.147 3.6 0 1.495.782 2.798 1.942 3.486-.02.17-.032.34-.032.514 0 2.21 1.708 4 3.818 4 .47 0 .92-.086 1.335-.25.62 1.334 1.926 2.25 3.437 2.25 1.512 0 2.818-.916 3.437-2.25.415.163.865.248 1.336.248 2.11 0 3.818-1.79 3.818-4 0-.174-.012-.344-.033-.513 1.158-.687 1.943-1.99 1.943-3.484z"
          fill="#1DA1F2"
        />
        <path
          d="M10.2 15.8l-3.3-3.3 1.4-1.4 1.9 1.9 5.3-5.3 1.4 1.4-6.7 6.7z"
          fill="#FFFFFF"
        />
      </svg>
    </span>
  );
}
