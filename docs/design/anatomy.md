# Boxdrop — UI Anatomy (Dropbox-inspired)

Fictional brand **Boxdrop**. Layout mirrors Dropbox web's anatomy: left nav rail,
top search header, central file table/grid, right preview/activity panel, blue accent.
No copied logos or assets; inline SVG icons only.

## Regions

| Region | Width / height | Scroll owner | Notes |
|--------|---------------|--------------|-------|
| Left sidebar | 260px (icon-only 72px < 1024px) | Own vertical scroll | Logo mark + wordmark, primary "New" button, nav items, Smart collections, quota bar pinned bottom |
| Top header | 56px | None (fixed) | Breadcrumbs left, global search center (max 560px), view toggle + avatar right |
| Main content | fluid | Own vertical scroll | File list (table) or grid (cards); toolbar row with sort + selection actions |
| Right panel | 340px, overlay drawer < 1280px | Own vertical scroll | Preview: icon, name, metadata rows, text content, versions, members, activity |
| Modals/menus | centered / anchored | — | Share dialog, create dialog, move dialog, settings; z-order: menus < modals < toasts |

## Dimensions & density

- Base spacing 4px scale: 4/8/12/16/20/24/32.
- List row height 44px (compact, Dropbox-like); grid card min 180px.
- Sidebar nav item height 36px, radius 8px; active item = accent-tinted bg + accent text.
- Header 56px; search input height 36px radius 8px.
- Avatar 32px (28px in rows), deterministic hue from name hash.

## Typography

- System sans stack (`-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial`).
- Scale: 12 (micro labels, uppercase tracking-wide) / 13 (secondary) / 14 (body) / 16 (titles) / 20 (page headings).
- Weights: 400 body, 500 emphasis, 600 headings. No letter-spacing on body text.

## Color (light theme, Dropbox-like)

- App bg `#f7f9fc`-family token `--bg-app`; sidebar `--bg-rail` white; panel `--bg-panel` white.
- Separation by 1px `--border-subtle` borders + lightness steps, shadows only on menus/modals.
- Accent blue `--accent` (#0061ff family) for primary buttons, active nav, links, focus rings.
- Text: `--text-primary` near-black blue-grey, `--text-secondary`, `--text-muted`.
- Danger `--danger` red for delete-forever; success `--success` green for quota-ok states.
- File-type icon chips: doc blue, sheet green, slides amber, image violet, video rose, archive grey, folder blue.

## Iconography

- Inline SVG, 24px grid, 1.8px stroke, rounded caps/joins, `currentColor`.
- Sizes: 16px inline, 20px nav/rows, 24px headers. Never emoji as chrome.

## Micro-interactions

- Nav item hover: one token-step bg shift; active: accent tint.
- Row hover: `--bg-hover`; selected row: `--bg-active` + left accent bar.
- Hover-revealed trailing row actions (opacity transition 120ms ease-out).
- Menus/modals: 120–180ms fade+scale(0.98→1); `prefers-reduced-motion` collapses to instant.
- Press feedback: `active:scale-[0.98]` equivalent via token class.

## Responsive

- ≥1024px: full sidebar + optional right panel.
- 768–1023px: icon-only rail (72px), right panel becomes overlay drawer.
- <768px: single pane, sidebar hidden behind hamburger drawer, touch targets ≥40px.

## States

Every view: skeleton (geometry-mirroring), empty (icon + copy + CTA), error (panel + retry),
populated. Every control: default/hover/focus-visible/active/disabled/loading.
