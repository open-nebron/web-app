# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Signed-in Nebron community members and creators checking in throughout the day across desktop browsers and mobile web viewports (including active streams, encrypted messaging, and public feeds) to read updates, join live rooms, post thoughts or media, and discover new creators.

## Product Purpose

Deliver a fast, cohesive social home base where users can consume ranked and chronological feeds without algorithmic opacity, scan active stories and live streams immediately, publish posts in place, and manage what enters their feed.

## Positioning

Nebron pairs transparent Ranking v2 recommendations (per-item reason labels, creator diversity via MMR, and direct negative-signal controls) with real-time Stories, LiveKit streams, Spaces, and end-to-end encrypted chat inside one unified web client.

## Operating Context

- Desktop-primary and mobile-web responsive shell (`AppShell` sidebar on desktop, bottom bar on mobile, `AppHeader` top bar).
- Supports dark and light themes seamlessly.
- Home (`/`) serves `For you` (personalized Recommendation v2 feed), `Following` (chronological followed feed), and `Following tags` feeds, plus Stories (`StoryBar`), active Live streams (`GoLiveBanner`), inline publishing (`PostComposer`), creator discovery (`SuggestedUsersWidget`), pull-to-refresh, scroll-position memory per tab, and keyboard navigation (`j`, `k`, `l`, `c`, `s`, `Esc`).

## Capabilities and Constraints

- Must preserve all existing Home features, routes, `data-testid` contracts, keyboard shortcuts, scroll restoration, pull-to-refresh, and Recommendation v2 reason labels / feedback controls.
- Light and dark modes share semantic Tailwind/Recharts CSS variables alongside OKLCH tinted surface tokens for clean hierarchy.
- Media URLs normalize dynamically for localhost, MinIO, and active Cloudflare tunnels.

## Product Principles

1. **Feed and reading clarity come first**: Keep posts legible and uncrowded; stories, live streams, and composer support the stream without burying it under stacked boxes.
2. **Transparent control over noise**: Recommendation explanations, negative feedback menus, and feed tabs give readers direct control over their timeline.
3. **Calm precision across themes**: Use tinted neutrals, hairline structure, and reserved live accents so both dark and light modes stay effortless to scan.
