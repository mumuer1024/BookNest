# BookNest Design System (`DESIGN.md`)

> **Visual Direction**: Archival Folio（典藏书志）  
> **Scope**: BookNest WebUI (`web/`) — Personal Digital Library & Z-Library Companion  
> **Last Verified**: `2560×1440`, `1920×1080`, `1366×768`, `390×844`

---

## 1. Design Tokens & Color Palette

All colors are defined via CSS custom properties in `web/src/index.css` and switched via the `.dark` class on `<html>`.

| Token | Light Mode (Default) | Dark Mode (`.dark`) | Usage |
| --- | --- | --- | --- |
| `--bg-page` | `#f7f6f2` | `#111315` | Page canvas |
| `--bg-surface` | `#ffffff` | `#181b1f` | Elevated cards, drawers, header, modals |
| `--bg-subtle` | `#efede7` | `#20242a` | Segmented control tracks, subtle containers |
| `--bg-hover` | `#ebe8e0` | `#282d35` | Interactive hover surfaces |
| `--ink-primary` | `#16181a` | `#eff1f3` | Primary titles, body, active controls |
| `--ink-secondary` | `#4e555e` | `#b0b7c0` | Authors, descriptions, secondary labels |
| `--ink-muted` | `#666e78` | `#8a929c` | Metadata, table headers, timestamps |
| `--border-hairline` | `#e2dfd7` | `#272c33` | Card borders, section dividers |
| `--border-strong` | `#cbc6bb` | `#39404a` | Form inputs, secondary buttons |
| `--accent` | `#1d4e3e` | `#4aa886` | Primary CTAs, active tabs, focus accents |
| `--accent-hover` | `#163d30` | `#5cb997` | Primary CTA hover |
| `--accent-soft` | `#e8f0ec` | `#1a2d26` | Saved state tint, subtle toast background |
| `--accent-ink` | `#ffffff` | `#0c1713` | Text on `--accent` |
| `--status-success` | `#1d6b45` | `#4ade80` | Healthy mirror, authenticated, saved |
| `--status-warning` | `#9a5808` | `#fbbf24` | Session expired banner |
| `--status-danger` | `#a62b2b` | `#f87171` | Failed download, unreachable mirror |

---

## 2. Typography & Bilingual (zh-CN / en) System

- **Font Families (max 2)**:
  - Display / Book Titles (`--font-display`): `"Newsreader", "Noto Serif SC", "Songti SC", Georgia, serif`
  - UI / Body (`--font-sans`): `"Plus Jakarta Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
- **Numeric Alignment**: Use `tabular-nums` on all file sizes, years, page counts, quotas, and latency metrics (no 3rd monospace font).
- **3-Size Body Scale**:
  - `--text-heading`: `1.125rem` (`18px`) — section titles, list/task titles
  - `--text-body`: `0.9375rem` (`15px`) — primary UI copy, synopses, buttons
  - `--text-sm` (`.text-meta`): `0.8125rem` (`13px`) — metadata, table headers, secondary labels (no `< 13px` text above the fold)
- **Internationalization (`web/src/i18n/`)**:
  - Default locale: `zh-CN`; secondary locale: `en`, persisted in `localStorage` (`booknest:locale`).
  - All UI copy is sourced from `messages.ts` via `useI18n()`.
  - Original book metadata (`name`, `authors`, `publisher`, `description`) is never translated.

---

## 3. Layout, Widescreen & Responsive Rules

- **Opening Screen**: Opens directly into the live library workspace (no marketing hero banner).
- **Container Widths**:
  - Global header, main workspace (`Discover`, `Downloads`), and footer align to `max-w-[1440px]` with `px-4 sm:px-6 lg:px-8`.
  - `Settings` remains compact at `max-w-3xl` to prevent over-stretched form fields on widescreen displays.
- **Responsive Grid (`Discover` Shelf Grid)**:
  - Adapts column count by viewport/container width rather than stretching covers:
  - `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6`.
- **View Modes (`Discover`)**:
  - **Shelf Grid (`grid`)** and **Compact List (`list`)**, persisted in `localStorage` (`booknest:view-mode`).
- **Mobile (`< 640px`, e.g. `390×844`)**:
  - Top header compacts to brand wordmark + language toggle + theme toggle.
  - Fixed 3-item bottom navigation bar (`Discover`, `Downloads`, `Settings`).

---

## 4. Cover Rendering & Component Conventions

- **Book Covers (`BookCover.tsx`)**:
  - Strictly `aspect-[2/3]`.
  - When `coverUrl` is present, renders `<img>` with `object-contain` on `--bg-subtle` mat (never distorting aspect ratio), with a pulse loading state.
  - When `coverUrl` is absent or fails to load (`onError`), falls back to the bespoke SVG/typographic editorial cover.
  - **Zero floating badges/pills over covers**. Metadata is rendered in plain typographic hierarchy (`EPUB · 8.4 MB · 2017`).
- **Interactive Primitives**: Built on Radix UI (`Dialog`, `Tabs`, `Switch`) styled with `--*` tokens. Explicit CSS transitions (`150ms–200ms`), honoring `prefers-reduced-motion`.
- **Production vs Prototype Separation**: Simulated UI state controls (`import.meta.env.DEV`) are stripped in production builds.
