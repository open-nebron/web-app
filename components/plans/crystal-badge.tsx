'use client';

import * as React from 'react';

export type CrystalTier = 'free' | 'crystel_lite' | 'crystel';

/**
 * Custom non-text SVG emblems for Nebron tiers:
 * - `crystel_lite`: sharp tall ice-prism crystal spire with faceted refraction lines
 * - `crystel`: royal multi-cut crystal cluster with side shards & prismatic star glints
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
          d="M12 2.2L6.5 9.2L12 21.8L17.5 9.2L12 2.2Z"
          stroke="#71717a"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M6.5 9.2H17.5" stroke="#52525b" strokeWidth="1.2" />
        <path d="M12 2.2V21.8" stroke="#52525b" strokeWidth="1" strokeOpacity="0.6" />
      </svg>
    );
  }

  if (plan === 'crystel_lite') {
    return (
      <span
        title="Crystel Lite"
        aria-label="Crystel Lite"
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        style={{ filter: 'drop-shadow(0 0 5px rgba(56, 189, 248, 0.55))' }}
      >
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <defs>
            <linearGradient id="cl-left" x1="6" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="45%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
            <linearGradient id="cl-right" x1="12" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="55%" stopColor="#0ea5e9" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
            <linearGradient id="cl-crown" x1="12" y1="1.5" x2="12" y2="10.5" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          {/* Left spire half */}
          <path d="M12 1.5L5.2 9.8L12 22.5V1.5Z" fill="url(#cl-left)" />
          {/* Right spire half */}
          <path d="M12 1.5L18.8 9.8L12 22.5V1.5Z" fill="url(#cl-right)" />
          {/* Diagonal internal refraction facets */}
          <path d="M12 1.5L8.6 10L12 14.2V1.5Z" fill="url(#cl-crown)" />
          <path d="M5.2 9.8L8.6 10L12 22.5L5.2 9.8Z" fill="#0284c7" fillOpacity="0.35" />
          <path d="M18.8 9.8L15.4 10L12 22.5L18.8 9.8Z" fill="#082f49" fillOpacity="0.38" />
          <path d="M8.6 10H15.4L12 14.2L8.6 10Z" fill="#e0f2fe" fillOpacity="0.45" />
          {/* Crisp rim highlight */}
          <path
            d="M12 1.5L5.2 9.8L12 22.5L18.8 9.8L12 1.5Z"
            stroke="#e0f2fe"
            strokeOpacity="0.72"
            strokeWidth="0.75"
            strokeLinejoin="round"
          />
          <path d="M5.2 9.8L12 14.2L18.8 9.8" stroke="#f0f9ff" strokeOpacity="0.45" strokeWidth="0.65" />
          {/* Specular spark */}
          <circle cx="9.2" cy="6.2" r="0.9" fill="#ffffff" fillOpacity="0.95" />
        </svg>
      </span>
    );
  }

  return (
    <span
      title="Crystel"
      aria-label="Crystel"
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ filter: 'drop-shadow(0 0 7px rgba(192, 132, 252, 0.72))' }}
    >
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id="cr-main" x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="40%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
          <linearGradient id="cr-wing-l" x1="1" y1="8" x2="9" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id="cr-wing-r" x1="15" y1="8" x2="23" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#c084fc" />
            <stop offset="100%" stopColor="#db2777" />
          </linearGradient>
          <linearGradient id="cr-shine" x1="12" y1="1.5" x2="12" y2="11" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#f5d0fe" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        {/* Left side crystal shard */}
        <path
          d="M5.4 7.5L1.8 11.8L8.4 20.5L7.4 10.6L5.4 7.5Z"
          fill="url(#cr-wing-l)"
          stroke="#cffafe"
          strokeOpacity="0.55"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
        {/* Right side crystal shard */}
        <path
          d="M18.6 7.5L22.2 11.8L15.6 20.5L16.6 10.6L18.6 7.5Z"
          fill="url(#cr-wing-r)"
          stroke="#fce7f3"
          strokeOpacity="0.55"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
        {/* Center royal crystal spire */}
        <path
          d="M12 1.8L6.2 9.4L12 22.4L17.8 9.4L12 1.8Z"
          fill="url(#cr-main)"
        />
        {/* Facet highlights */}
        <path d="M12 1.8L9.2 9.4H14.8L12 1.8Z" fill="url(#cr-shine)" />
        <path d="M9.2 9.4L12 22.4L14.8 9.4H9.2Z" fill="#f5d0fe" fillOpacity="0.34" />
        <path d="M6.2 9.4L9.2 9.4L12 22.4L6.2 9.4Z" fill="#ffffff" fillOpacity="0.22" />
        <path d="M17.8 9.4L14.8 9.4L12 22.4L17.8 9.4Z" fill="#701a75" fillOpacity="0.32" />
        {/* Crisp outer rim */}
        <path
          d="M12 1.8L6.2 9.4L12 22.4L17.8 9.4L12 1.8Z"
          stroke="#fae8ff"
          strokeOpacity="0.82"
          strokeWidth="0.75"
          strokeLinejoin="round"
        />
        {/* Top-right star glint */}
        <path
          d="M19.8 1.8L20.3 3.4L21.9 3.9L20.3 4.4L19.8 6L19.3 4.4L17.7 3.9L19.3 3.4L19.8 1.8Z"
          fill="#ffffff"
        />
        {/* Bottom-left tiny twinkle */}
        <circle cx="4.3" cy="5.2" r="0.85" fill="#e0f2fe" />
      </svg>
    </span>
  );
}
