# Design System — Nebron Web

## Overview
Achromatic black, charcoal graphite, and neutral gray interface built around high contrast, quiet chrome, and zero decorative color or AI-template clutter across light and dark modes.

## Color Tokens (Achromatic Monochrome)
Defined in `app/globals.css`:
- **Dark Theme**: Pure matte obsidian (`#0a0a0a` / `oklch(0.105 0 0)`), raised graphite surfaces (`#121212` / `oklch(0.135 0 0)`), subtle `0 0% 14%` hairlines, muted gray secondary copy (`#949494`), and high-contrast `#ededed` primary ink/actions.
- **Light Theme**: Crisp neutral paper (`#fafafa` / `oklch(0.985 0 0)`), `#ffffff` raised surfaces, `#e3e3e3` hairlines, and `#171717` primary ink/actions.
- **Zero blue/purple theme tint**: All surfaces, borders, tabs, mentions, hashtags, and primary buttons remain strictly neutral monochrome (`0` chroma). Only true semantic indicators carry hue (`--home-live` red for active streams, green dot for connected socket, rose heart when liked).

## Typography
Configured in `app/layout.tsx`:
- **Headings & UI**: `Plus Jakarta Sans` (`--font-display`, weights `500`, `600`, `700`) via `.font-display`
- **Reading Body**: `Inter` (`--font-sans`) with `tabular-nums` for post counts, viewer counts, and timestamps

## Layout & Rhythm
- **Home (`/`)**:
  - Single sticky `AppHeader` (`64px` desktop) combining `Home`, live connection status, feed tabs (`For you`, `Following`, `Following tags`) with a crisp `2px` monochrome active underline, and refresh/avatar actions.
  - Centered content shell (`max-w-5xl` container with `max-w-2xl` primary feed column) containing full `64px` `StoryBar`, `GoLiveBanner` (with `View all` and per-stream `Watch` controls), `find-friends-onboarding-banner`, bordered `PostComposer`, `cold-start-banner`, and bordered `PostCard` stream using `--home-surface` and `--home-hairline`.
  - Sticky `320px` (`w-80`) right rail on desktop hosting `Suggested for you` (`SuggestedUsersWidget`) and `<kbd>` keyboard shortcuts.
