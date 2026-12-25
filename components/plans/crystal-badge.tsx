'use client';

import * as React from 'react';

export type CrystalTier = 'free' | 'crystel_lite' | 'crystel';

/**
 * Non-text crystal emblem used next to usernames and on plan cards.
 * - `crystel_lite`: icy cyan faceted crystal shard
 * - `crystel`: vivid violet → fuchsia → cyan prismatic diamond crystal
 */
export function CrystalBadge({
  plan,
  size = 18,
  showEmpty = false,
  className = '',
}: {
  plan?: CrystalTier | null;
  size?: number;
  showEmpty?: boolean;
  className?: string;
}) {
  if (!plan || plan === 'free') {
    if (!showEmpty) return null;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-label="Free"
        className={className}
      >
        <path
          d="M12 2.5L4.5 9.5L12 21.5L19.5 9.5L12 2.5Z"
          stroke="#71717a"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M4.5 9.5H19.5" stroke="#52525b" strokeWidth="1.2" />
      </svg>
    );
  }

  if (plan === 'crystel_lite') {
    return (
      <span
        title="Crystel Lite"
        aria-label="Crystel Lite"
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        style={{ filter: 'drop-shadow(0 0 4px rgba(56, 189, 248, 0.55))' }}
      >
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <defs>
            <linearGradient id="clite-outer" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#bae6fd" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
            <linearGradient id="clite-top" x1="12" y1="2" x2="12" y2="10" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f0f9ff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          <path
            d="M12 2L4.5 9.2L12 22L19.5 9.2L12 2Z"
            fill="url(#clite-outer)"
          />
          <path d="M12 2L8.2 9.2H15.8L12 2Z" fill="url(#clite-top)" />
          <path d="M8.2 9.2L12 22L15.8 9.2H8.2Z" fill="#e0f2fe" fillOpacity="0.28" />
          <path
            d="M12 2L4.5 9.2L12 22L19.5 9.2L12 2Z"
            stroke="#e0f2fe"
            strokeOpacity="0.6"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      title="Crystel"
      aria-label="Crystel"
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ filter: 'drop-shadow(0 0 6px rgba(192, 132, 252, 0.72))' }}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id="crystel-body" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="42%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
          <linearGradient id="crystel-facet-l" x1="5" y1="9" x2="12" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <path
          d="M7 3.5H17L21.5 9.2L12 21.5L2.5 9.2L7 3.5Z"
          fill="url(#crystel-body)"
        />
        <path d="M7 3.5L9.2 9.2H14.8L17 3.5H7Z" fill="#ffffff" fillOpacity="0.48" />
        <path d="M2.5 9.2H9.2L12 21.5L2.5 9.2Z" fill="url(#crystel-facet-l)" />
        <path d="M9.2 9.2H14.8L12 21.5L9.2 9.2Z" fill="#f5d0fe" fillOpacity="0.32" />
        <path
          d="M7 3.5H17L21.5 9.2L12 21.5L2.5 9.2L7 3.5Z"
          stroke="#fae8ff"
          strokeOpacity="0.7"
          strokeWidth="0.85"
          strokeLinejoin="round"
        />
        {/* Tiny corner star glint */}
        <path
          d="M19.8 2.2L20.3 3.7L21.8 4.2L20.3 4.7L19.8 6.2L19.3 4.7L17.8 4.2L19.3 3.7L19.8 2.2Z"
          fill="#ffffff"
        />
      </svg>
    </span>
  );
}
