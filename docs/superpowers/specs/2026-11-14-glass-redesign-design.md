# Paperback redesign: Deep forest glass

Date: 2026-11-14
Status: approved direction, design doc pending approval

## Intent and why

The owner finds the current look "too robust": a heavy solid green header, plain white cards, default-looking controls. They want Paperback to look modern, keep green as the main colour and orange as the accent, and use glass effects.

Navigation is the second problem, and it is concrete:

- The settings button is in an odd place and does not look like a settings button (an unlabelled sun-like icon in the header corner).
- Getting back to the library from a paper is unclear. The only way is tapping the "Paperback" title; there is no back button.

Success: someone opening the app for the first time can find Settings and get back to the Library without thinking, and the app feels like a polished, current mobile app.

## Goals

- A new visual identity, "Deep forest": near-black green grounds, emerald primary, orange accent, frosted/smoked glass on floating surfaces.
- Clear navigation on every screen through one shared glass top bar (layout below).
- A matching light theme, so the existing System / Light / Dark setting keeps working.
- Quiet, purposeful motion following Emil Kowalski's design-engineering rules.

## Non-goals

- No change to features, data, parsing, import, speech or storage logic.
- No new screens and no new routes.
- No CSS framework or component library (no Tailwind, no UI kit). Styling stays in the existing CSS modules and `tokens.css`.
- No marketing/landing page.

## Anti-goals (a failure even if it technically works)

- Reading text that is harder to read than today (blur or glow behind body text, low contrast).
- Glass that stutters when scrolling on a mid-range phone.
- Orange used everywhere so it stops meaning "this is what's playing / press here to play".
- Anything that breaks offline use (for example fonts loaded from Google at runtime).

## Constraints

- Mobile-first PWA; installed on phones; must work offline for saved papers.
- React 18 + Vite + CSS modules; themes via `:root`, `:root[data-theme='dark'|'light']` and the `prefers-color-scheme` media query (see `src/app/useTheme.ts`, `src/app/styles/tokens.css`).
- WCAG AA contrast in both themes (4.5:1 body text, 3:1 large text and UI component edges against what is actually behind them, including glass over the background glow).
- Tap targets at least 44px (`--tap-size`).
- `prefers-reduced-motion: reduce` turns off all non-essential motion.
- Existing tests keep passing; tests that assert the old navigation or the "Play all" button are updated to the new labels, not deleted.

## Approaches considered

1. **Restyle in place (chosen).** Replace the tokens, rework each component's CSS module, add one shared top-bar component. Builds on what the project already uses, keeps every feature's markup and tests mostly intact.
2. **Adopt Tailwind or a UI kit.** Would mean rewriting every component's markup and styles for no visible gain over approach 1, and puts the reader and PDF work at risk.
3. **Bottom tab bar / floating pill navigation** (navigation alternatives). Rejected by the owner: with only Library and Settings a tab bar is mostly empty, and both options compete with the player bar at the bottom of the reader.

Visual directions shown: A "Sage paper" (warm light, serif), B "Deep forest" (dark, glowing glass), C "Fresh mint" (bright, all sans). The owner chose **B**. Mockup: `.superpowers/brainstorm/305-1794686767/content/visual-direction.html`. The mockup is a sketch: where it differs from this doc (it blurs the add-paper panel and draws the glows with blurred elements), this doc wins.

## Decided by the owner

### Navigation (option A)

One floating glass top bar, inset from the screen edges with rounded corners, sitting below the safe-area inset.

```
Library:  [ ▣ Paperback                 ⚙ Settings ]
Reader:   [ ‹ Library    Short title…   ☰ Contents ]
Settings: [ ‹ Library    Settings                  ]
```

- "Settings" is a labelled button with a proper cog icon (not the current sun-like glyph).
- "‹ Library" is a labelled back button that always goes to `/` (a link, not `history.back()`, so it works when a paper was opened from a share or a fresh tab).
- In the reader, "Contents" moves from the toolbar above the text into the top bar, so it is always reachable.
- The separate "Play all" button above the text goes away. The player bar's Play button already starts the paper from its resume point when idle (`PlayerBar` `onPlay` → `playAll(paper, resumeBlockFor(paper))`); its accessible name stays "Play"/"Pause". The Resume prompt ("Continue" / "Start over") stays.

### Look: Deep forest

Dark theme (the main identity), values from the chosen mockup:

| Token | Value | Use |
|---|---|---|
| bg | `#0b1612` | page ground |
| glow 1 | `#1f7a53` | soft emerald light, top-left, behind content |
| glow 2 | `#b85a12` | soft amber light, lower-right, behind content |
| glass | `rgba(22,40,33,.5)` + `backdrop-filter: blur(18–20px) saturate(1.6)` | top bar, player, sheets, dialogs, toasts, menus |
| glass edge | `rgba(255,255,255,.1)` 1px border | glass and card outlines |
| card | `rgba(255,255,255,.05)` | paper cards, add-paper panel, settings groups |
| chip | `rgba(255,255,255,.08)` | secondary buttons, fields, speed button |
| text | `#e8efe9` | |
| muted | `#9bb0a4` | must still pass 4.5:1 where used for body-size text |
| primary | `#3fbf86` (text on it `#06140e`) | primary buttons, logo mark, links |
| primary ink | `#5fd49d` | green text such as the "‹ Library" label and section kickers |
| accent | `#ff9a3d` (icon on it dark) | Play button, progress fills, current-paragraph marker |
| highlight | `rgba(255,154,61,.12)` + 3px inset accent bar on the left | the paragraph being read |

Orange is reserved for: the Play/Pause button, progress bars, the current-paragraph highlight, and the focus ring. Everything else interactive is green or neutral.

### Glass rules

- Glass only on surfaces that float over content: top bar, player bar, bottom sheets, dialogs, toasts, the paper "more options" menu, the back-to-current chip.
- Paper cards and panels are lightly tinted (`card` token), without blur, to keep scrolling cheap.
- Reading text sits on the solid page ground; the background glow is dimmed in the reader so it never sits right behind paragraphs at full strength.
- `@supports not (backdrop-filter: blur(1px))` (and `-webkit-` variant): glass falls back to a near-opaque version of the same colour.

### Type

- UI: Geist. Titles and reading text: Source Serif 4.
- Bundled with the app (e.g. `@fontsource-variable/geist`, `@fontsource-variable/source-serif-4`, or the closest available packages), so they are precached and work offline. Never loaded from Google at runtime.

### Motion (Emil Kowalski's rules)

- Custom curves: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`.
- Pressables (buttons, icon buttons, list cards, Play): `transform: scale(0.97)` on `:active`, 120–160ms ease-out. Transitions name exact properties, never `all`.
- Bottom sheets slide up with the drawer curve (~300ms); dialogs fade + scale from 0.96 (~200ms, centred origin); toasts enter and leave from the same edge; the paper menu scales from its trigger corner.
- No animation on list items or paragraphs appearing, no scroll-triggered effects. The current-paragraph highlight may cross-fade its background (~150ms).
- `prefers-reduced-motion: reduce` disables transforms and slides (opacity-only or instant).

### Light theme

Owner approved "a matching light version" in principle; exact values are the builder's call (below). It keeps the same structure: same glass rules, same greens, orange only for the same jobs.

## Builder's calls (Claude's proposals, not owner decisions)

- **Top bar implementation.** A shared `TopBar` component in `src/components/ui/` with `leading`, `title` and `trailing` slots. `Layout` renders it for `/` and `/settings`; the reader route renders its own `TopBar` (it needs the paper title and the Contents action), and `Layout` skips its bar on `/read/*`. Equivalent structures are fine.
- **Logo mark.** A small rounded square in primary green with a simple document glyph, next to the "Paperback" wordmark; this stays a link to `/` with accessible name "Paperback".
- **Light theme values.** Starting point: ground `#eef3ef`, glows `#a9d6b8` / `#f7c08a` at low strength, glass `rgba(255,255,255,.55)`, text `#10241b`, muted `#4f6359`, primary `#1d7a52` (white text), accent `#ef7d1a` for the Play fill with a dark icon, and a darker orange such as `#b4560a` wherever orange is used as text or a thin line. Tune until every pairing passes AA.
- **Background glow.** Implemented with fixed radial gradients on the page ground (no animated or blurred elements), so it costs nothing while scrolling.
- **Status bar / PWA colours.** `<meta name="theme-color">` and the manifest `theme_color` / `background_color` in `vite.config.ts` move to the new grounds (dark `#0b1612`; a light `theme-color` via `media="(prefers-color-scheme: light)"`).
- **Every remaining screen part** is restyled to the same system: add-paper form, import status, "already in your library" notice, paper list items and menu, storage footer, paper header, completeness banner, resume prompt, section headings, paragraphs, figures and tables, media viewer, contents sheet, settings groups and fields, access-code dialog, confirm dialog, toast, spinner, progress bar, back-to-current chip. Danger actions keep a red, adjusted for contrast in both themes.
- **Process.** Use the impeccable skill (in `.claude/skills/impeccable`) for the build and its audit/critique passes; apply the emil-design-eng rules for interactions; borrow the Taste Skill's general rules (one consistent system: one button family, one card style, one radius scale; no violet) but not its marketing-site pipeline, which targets company websites.

## Verification

- `npm run typecheck`, `npm run lint`, `npm test` pass.
- Visual check of Library (empty and with papers), Reader (idle, playing, contents open, media viewer, resume prompt), Settings, and each dialog, at 390px and at desktop width, in both themes.
- Contrast checked against the actual composite background in both themes.
- Reduced-motion checked.
