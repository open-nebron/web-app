# Design System — Nebron Web

## Overview
Editorial precision interface for Nebron's social reading stream (`/` Home) and connected real-time views across both light and dark modes. Neutral surfaces are tinted slightly cool (`250–260` hue) to eliminate sterile pure white/black planes, while reserving color strictly for interactive state and live broadcasts.

## Color Tokens (OKLCH + Semantic Variables)
Defined in `app/globals.css`:
- **Light Surfaces**: `--home-canvas: oklch(0.985 0.005 255)`, `--home-surface: oklch(0.995 0.003 255)`, `--home-surface-subtle: oklch(0.958 0.008 255)`, `--home-hairline: oklch(0.892 0.012 255)`
- **Dark Surfaces**: `--home-canvas: oklch(0.155 0.014 260)`, `--home-surface: oklch(0.185 0.016 260)`, `--home-surface-subtle: oklch(0.215 0.016 260)`, `--home-hairline: oklch(0.29 0.018 260)`
- **Interactive Accent**: `--home-accent` (`oklch(0.51 0.18 258)` light / `oklch(0.71 0.16 255)` dark) for active feed tab rule, onboarding links, recommendation attributions, and focus highlights
- **Live Indicator**: `--home-live` (`oklch(0.57 0.22 25)` light / `oklch(0.66 0.21 25)` dark) reserved exclusively for active live streams
- Existing Tailwind/Recharts HSL tokens (`--background`, `--foreground`, `--border`, `--primary`, etc.) remain synchronized for cross-route chart and shadcn/ui compatibility.

## Typography
Configured in `app/layout.tsx`:
- **Display & UI Headings**: `Plus Jakarta Sans` (`--font-display`, weights `500`, `600`, `700`) via `.font-display`
- **Reading Body**: `Inter` (`--font-sans`) at `16px` base with `tabular-nums` for post counts, viewer counts, and timestamps

## Layout & Rhythm
- **Home (`/`)**:
  - Sticky `AppHeader` followed by a hairline-delimited sticky editorial tab bar (`For you`, `Following`, `Following tags`) with a `2px` underline active rule.
  - Primary two-column container (`max-w-[1060px]`): a `640px` reading column (cardless `StoryBar` pulse strip, cardless `GoLiveBanner` horizontal strip, flush integrated `PostComposer`, single-slot contextual onboarding notice, `PostList`) paired with a sticky `300px` right rail (`SuggestedUsersWidget` + keyboard shortcut `<kbd>` reference).

## Browser Surfaces & Accessibility
- Styled `::selection`, `caret-color`, hairline `scrollbar-color`, `scrollbar-gutter: stable`, and `text-underline-offset: 3px` in `app/globals.css`.
- Visible `:focus-visible` outlines, full `role="tablist"` / `role="tab"` semantics, and preserved keyboard shortcuts (`j`, `k`, `l`, `c`, `s`, `Esc`).
