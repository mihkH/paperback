# Deep Forest Glass Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle Paperback into the "Deep forest" glass look and replace the header with a clear, labelled navigation bar on every screen.

**Architecture:** New design tokens in `tokens.css` drive every component's existing CSS module. One new shared `TopBar` component provides navigation: `Layout` renders it on `/` and `/settings`, and `ReaderPage` renders its own (paper title + Contents). No feature, store or parsing logic changes.

**Tech Stack:** React 18, React Router 6, Vite 8, CSS modules, Vitest + Testing Library. New deps: `@fontsource-variable/geist@5.3.0`, `@fontsource-variable/source-serif-4@5.3.1`.

**Spec:** `docs/superpowers/specs/2026-11-14-glass-redesign-design.md` (read it; the colour table and glass/motion rules there are binding).

## Global Constraints

- Work on a branch (`redesign/deep-forest`), never directly on `main`.
- No CSS framework or UI kit. Styles stay in CSS modules + `src/app/styles/*.css`.
- No changes to stores, parsing, import, speech or storage code.
- Dark theme values exactly as the spec's table; light theme values start from the spec's "Light theme values" line and are tuned only to pass contrast.
- Orange (`--color-accent*`) only for: Play/Pause, progress fills, current-paragraph highlight, focus ring.
- Glass (`backdrop-filter`) only on: top bar, player bar, sheets, dialogs, toasts, paper menu, back-to-current chip. Cards: tint only, no blur.
- Every glass rule has a `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` fallback to a near-opaque background.
- Background glow: fixed radial gradients only (no blurred or animated elements).
- WCAG AA: 4.5:1 body text, 3:1 large text and control edges, measured against the real composite background, both themes.
- Tap targets ≥ 44px (`--tap-size`).
- Motion: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`; press = `scale(0.97)` over 120–160ms; never `transition: all`; nothing animates on list/paragraph appearance or scroll; `prefers-reduced-motion: reduce` removes transforms/slides.
- Fonts bundled via the fontsource packages, never loaded from Google at runtime.
- `index.html` `<meta name="theme-color">` and `vite.config.ts` manifest colours updated to the new grounds.
- Tests that assert old labels are updated, not deleted. `npm run typecheck`, `npm run lint`, `npm test` pass after every task.

## Review Focus

1. **Content under the fixed top bar.** Jumping to a section from Contents, "Continue", or "Back to current" must land the target below the bar, not under it → `scroll-margin-top` on sections/blocks (Task 3).
2. **Long paper titles in the reader bar.** A 200-character title must truncate with an ellipsis and never push "Contents" off screen at 320px width (Task 3).
3. **Reader loading and missing-paper states.** The "‹ Library" back link must exist while loading and on "This paper isn't in your library any more" (Task 3, tested).
4. **Theme override against the OS.** Setting Light while the OS is dark (and the reverse) must give the full light (dark) palette, glows included → tokens defined under both `:root[data-theme=…]` and the media query (Task 1, checked visually in Task 9).
5. **No backdrop-filter support** (older browsers, some WebViews, low-power modes): glass surfaces stay readable via the `@supports not` fallback (Tasks 4–5, checked in Task 9 by disabling the property in devtools).

---

### Task 1: Tokens, fonts, global ground

**Files:**
- Modify: `src/app/styles/tokens.css`, `src/app/styles/global.css`, `src/main.tsx`, `index.html`, `vite.config.ts:18-19`, `package.json`

**Interfaces:**
- Produces (CSS custom properties every later task uses; keep the existing names working, add the new ones):
  - Existing, re-valued: `--color-primary`, `--color-primary-strong`, `--color-accent`, `--color-accent-strong`, `--color-on-accent`, `--color-bg`, `--color-surface`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-highlight-bg`, `--radius`, `--space-1…6`, `--tap-size`.
  - New: `--color-primary-ink`, `--color-on-primary`, `--color-glass`, `--color-glass-solid` (fallback), `--color-glass-edge`, `--color-card`, `--color-chip`, `--color-danger`, `--color-on-danger`, `--glow-1`, `--glow-2`, `--blur-glass: blur(20px) saturate(1.6)`, `--radius-sm: 10px`, `--radius: 14px`, `--radius-lg: 20px`, `--shadow-float`, `--ease-out`, `--ease-drawer`, `--topbar-height: 56px`.
  - `--font-ui: 'Geist Variable', system-ui, …`; `--font-body: 'Source Serif 4 Variable', Georgia, serif`.

- [ ] **Step 1:** Create branch: `git checkout -b redesign/deep-forest`.
- [ ] **Step 2:** `npm install @fontsource-variable/geist@5.3.0 @fontsource-variable/source-serif-4@5.3.1`; import both in `src/main.tsx` before `tokens.css`.
- [ ] **Step 3:** Rewrite `tokens.css`: dark values from the spec table under both `:root[data-theme='dark']` and `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) }`; light values (spec's starting point) on `:root` and `:root[data-theme='light']`. Dark is not the default without the OS asking for it; System behaviour is unchanged.
- [ ] **Step 4:** `global.css`: `body` gets `background: var(--color-bg)` plus a `body::before` fixed full-viewport layer of two radial gradients (`--glow-1` top-left, `--glow-2` lower-right), `z-index: -1`, `pointer-events: none`; `color-scheme: light dark` per theme; `:focus-visible` uses `--color-accent`. The glow's opacity is a variable (`--glow-strength`, default 1) so Task 3 can dim it in the reader.
- [ ] **Step 5:** `index.html`: `theme-color` → `#0b1612` with `media="(prefers-color-scheme: dark)"`, plus a second tag for light with the light ground. `vite.config.ts`: `theme_color: '#0b1612'`, `background_color: '#0b1612'`.
- [ ] **Step 6:** Run `npm run typecheck && npm run lint && npm test` → all pass (no behaviour change yet).
- [ ] **Step 7:** Commit `feat(design): deep forest tokens, bundled fonts, glow ground`.

### Task 2: TopBar component and app navigation

**Files:**
- Create: `src/components/ui/TopBar.tsx`, `src/components/ui/TopBar.module.css`, `src/components/ui/TopBar.test.tsx`, `src/components/ui/icons.tsx`
- Modify: `src/app/Layout.tsx`, `src/app/Layout.module.css`, `src/app/App.test.tsx`

**Interfaces:**
- Produces:
  - `TopBar({ leading, title, trailing }: { leading: ReactNode; title?: ReactNode; trailing?: ReactNode }): JSX.Element` — renders `<header>` containing the glass bar; `title` is a non-heading `<span>` that truncates.
  - `BackToLibrary(): JSX.Element` — `<Link to="/">` with chevron icon + visible text "Library" (accessible name "Library").
  - `TopBarButton` styles exported as `topBarStyles.action` (class for links/buttons inside the bar: chip background, icon + label, ≥44px tall).
  - `icons.tsx`: `CogIcon`, `ChevronLeftIcon`, `ContentsIcon`, `LogoMark` (all `aria-hidden`, `currentColor`).
- Layout: renders `TopBar` with `leading = <Link to="/">LogoMark + "Paperback"</Link>` and `trailing = <Link to="/settings">CogIcon + "Settings"</Link>` on `/`; `leading = <BackToLibrary/>`, `title = "Settings"` on `/settings`; no bar on `/read/*` (use `useMatch('/read/:paperId')`). `/dev/spike` uses the Library variant.

- [ ] **Step 1: Write failing tests** in `App.test.tsx`:
  - at `/`: link `Paperback` has `href="/"`; link `Settings` has `href="/settings"` and its text content includes "Settings"; heading `Library` exists.
  - at `/settings`: link `Library` has `href="/"`; heading `Settings` exists; no link named `Settings`.
  - at `/read/missing`: no link named `Paperback` (the reader owns its bar).
  And `TopBar.test.tsx`: renders `leading`, `title`, `trailing`; title is not a heading (`queryByRole('heading')` is null).
- [ ] **Step 2:** `npm test -- src/app/App.test.tsx src/components/ui/TopBar.test.tsx` → FAIL.
- [ ] **Step 3:** Implement. Bar: `position: sticky; top: 0` wrapper with `padding-top: env(safe-area-inset-top)`, inner bar inset `var(--space-2)` from the sides, `height: var(--topbar-height)`, `border-radius: var(--radius-lg)`, `background: var(--color-glass)`, `backdrop-filter: var(--blur-glass)` (+ `-webkit-`), `border: 1px solid var(--color-glass-edge)`, `box-shadow: var(--shadow-float)`, `@supports not` fallback to `--color-glass-solid`. Max content width 720px, centred. Remove the old solid green header styles from `Layout.module.css`.
- [ ] **Step 4:** Same test command → PASS; then full `npm test`.
- [ ] **Step 5:** Commit `feat(nav): glass top bar with labelled Settings and Library back link`.

### Task 3: Reader navigation and content offsets

**Files:**
- Modify: `src/features/reader/ReaderPage.tsx`, `src/features/reader/ReaderPage.module.css`, `src/features/reader/ReaderPage.test.tsx`, `src/features/reader/SectionView.module.css`, `src/features/reader/ParagraphBlock.module.css`

**Interfaces:**
- Consumes: `TopBar`, `BackToLibrary`, `topBarStyles.action`, `ContentsIcon` (Task 2).
- ReaderPage renders `<TopBar leading={<BackToLibrary/>} title={paper.title} trailing={<button …>Contents</button>} />` (truncation is CSS). While loading and when the paper is missing it renders `<TopBar leading={<BackToLibrary/>} />`. The old `.toolbar` with "Play all" and "Contents" is deleted.

- [ ] **Step 1: Update/write failing tests** in `ReaderPage.test.tsx`:
  - `'plays from a section heading and plays all'`: replace the Play all click with `getByRole('button', { name: 'Play' })` (inside the `Player` region); expect `playAll` last called with `(paper, undefined)`.
  - `'Play all resumes from saved progress'` → rename `'Play resumes from saved progress'`; click `Play`; expect `(paper, 's1-b1')`.
  - new `'has no Play all button'`: `queryByRole('button', { name: 'Play all' })` is null.
  - new `'shows a Library back link'`: link `Library` with `href="/"` after load.
  - new `'shows a Library back link when the paper is missing'`: render with an unknown id; link `Library` exists; text "This paper isn't in your library any more." exists. (The old in-body "Back to library" link may be removed.)
  - `'opens the contents sheet…'` keeps working with the Contents button now in the bar.
- [ ] **Step 2:** `npm test -- src/features/reader/ReaderPage.test.tsx` → the new/changed tests FAIL.
- [ ] **Step 3:** Implement. Title span: `white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1`. Leading/trailing `flex: none`. At ≤360px width the Contents button may hide its text label visually (keep accessible name "Contents"). Add `scroll-margin-top: calc(var(--topbar-height) + env(safe-area-inset-top) + var(--space-4))` to section headings and every block with an `id`. Reader page class dims the body glow (e.g. a `[data-page='reader']` attribute on `<html>` set in an effect, glow opacity ~0.35) — or an equivalent that keeps paragraphs off the full-strength glow.
- [ ] **Step 4:** Same command → PASS; then full `npm test`.
- [ ] **Step 5:** Commit `feat(nav): reader bar with Library back link and Contents; drop Play all`.

### Task 4: Shared UI kit restyle and motion

**Files:**
- Modify: `src/components/ui/Button.module.css`, `IconButton.module.css`, `Sheet.module.css`, `ConfirmDialog.module.css`, `Toast.module.css`, `Spinner.module.css`, `ProgressBar.module.css`

**Interfaces:**
- Button variants keep their names (`primary | secondary | danger`). New meaning: `primary` = green (`--color-primary` / `--color-on-primary`), `secondary` = chip, `danger` = `--color-danger`. Orange is no longer a button colour.

- [ ] **Step 1:** Restyle per spec: radii from the new scale; pressables get `transition: transform 140ms var(--ease-out), background-color 150ms ease` and `:active { transform: scale(0.97) }`; sheet = glass, top radius `--radius-lg`, grab handle, enters with `translateY(100%) → 0` over 300ms `--ease-drawer` and backdrop fade; ConfirmDialog = glass, opacity + `scale(0.96 → 1)` 200ms `--ease-out`, centred origin; Toast = glass pill, enters/leaves from the bottom; ProgressBar fill = `--color-accent`; spinner faster (≤ 700ms per turn). Every motion rule wrapped so `prefers-reduced-motion: reduce` drops transforms (opacity-only or none). `@supports not` glass fallback on each glass surface.
- [ ] **Step 2:** `npm run typecheck && npm run lint && npm test` → PASS.
- [ ] **Step 3:** Commit `feat(design): glass sheets, dialogs and toasts; responsive press states`.

### Task 5: Player bar and back-to-current chip

**Files:**
- Modify: `src/features/player/PlayerBar.module.css`, `src/features/reader/BackToCurrentChip.module.css`, `src/features/player/SpeedControl.tsx` (class names only, if needed)

- [ ] **Step 1:** Player becomes a floating glass card: inset `var(--space-2)` from the sides and above `env(safe-area-inset-bottom)`, `--radius-lg`, glass + edge + `--shadow-float`, max 720px centred. Keep the element measured by the existing `--player-height` effect as the outer box (include the bottom inset in that box so content still clears it). Play: 56px circle `--color-accent`, dark icon (`--color-on-accent`), soft accent glow shadow, press scale. Prev/next as icon buttons; speed button as chip. Notices (error/hint) sit inside the card above the controls; their link buttons use `--color-primary-ink`, not orange. Chip: glass pill.
- [ ] **Step 2:** `npm test -- src/features/player` and full `npm test` → PASS.
- [ ] **Step 3:** Commit `feat(design): floating glass player`.

### Task 6: Library screen

**Files:**
- Modify: `src/features/library/LibraryPage.tsx`, `LibraryPage.module.css`, `AddPaperForm.module.css`, `ImportStatus.module.css`, `PaperList.module.css`, `PaperListItem.module.css`

- [ ] **Step 1:** Make the `Library` h1 visible (text stays exactly "Library", serif display style ~30px); keep its role so App/Library tests still find it. Add-paper panel: `--color-card` tint, field on chip, "Add paper" `primary`, "Upload PDF" `secondary`. Paper items: tinted cards, serif title, muted meta, accent progress bar, press scale on the link area; "more options" menu = glass, scales from its top-right trigger corner (`transform-origin: top right`, 160ms). Drag-over state: dashed `--color-primary` outline. "Already in your library" notice and footer restyled to the card system. Empty library state stays legible.
- [ ] **Step 2:** `npm test -- src/features/library src/app` → PASS.
- [ ] **Step 3:** Commit `feat(design): library in deep forest`.

### Task 7: Reader content

**Files:**
- Modify: `src/features/reader/PaperHeader.module.css`, `CompletenessBanner.module.css`, `ResumePrompt.module.css`, `SectionView.module.css`, `ParagraphBlock.module.css`, `FigureBlock.module.css`, `TableBlock.module.css`, `ContentsSheet.module.css`, `src/features/viewer/MediaViewer.module.css`, `src/features/reader/ReaderPage.module.css`

- [ ] **Step 1:** Reading column max ~680px on the solid ground; body text Source Serif 4, 18px/1.65. Paper header: kicker (journal · year) in `--color-primary-ink` small caps-style UI text, serif title, muted authors. Section headings in UI font. Current paragraph (`[data-current]`): `--color-highlight-bg` + `box-shadow: inset 3px 0 0 var(--color-accent)`, background cross-fade 150ms. Per-paragraph/section play buttons: quiet chip icons. Figures/tables on `--color-card` with `--radius`. Completeness banner and resume prompt as tinted cards (resume "Continue" = primary). Contents sheet list rows ≥44px with press state. Media viewer: dark glass toolbar over the image.
- [ ] **Step 2:** `npm test -- src/features/reader src/features/viewer` → PASS.
- [ ] **Step 3:** Commit `feat(design): reader content in deep forest`.

### Task 8: Settings and access dialog

**Files:**
- Modify: `src/features/settings/Settings.module.css`, `src/features/access/AccessCodeDialog.module.css`

- [ ] **Step 1:** Settings groups as tinted cards with serif group headings; radio options as ≥44px rows with a custom green indicator (native input kept for a11y); fields on chip with a green focus edge; the visible page `h1` "Settings" stays (the top bar title is a span, so there is one heading). Access-code dialog matches ConfirmDialog glass.
- [ ] **Step 2:** `npm test -- src/features/settings src/features/access` → PASS.
- [ ] **Step 3:** Commit `feat(design): settings in deep forest`.

### Task 9: Audit and finish

**Files:** any CSS module from Tasks 1–8 that the audit flags.

- [ ] **Step 1:** Run the impeccable audit and critique on the running app (`npm run dev`), per `.claude/skills/impeccable/SKILL.md`; fix every material finding.
- [ ] **Step 2:** Visual pass at 320, 390 and 1280 wide, Light and Dark (set via Settings, with the OS in the opposite mode): Library empty and full, Reader idle / playing / Contents open / media viewer / resume prompt / missing paper, Settings, Confirm and Access dialogs, a toast. Check Review Focus items 1–5 explicitly (item 5: disable `backdrop-filter` in devtools).
- [ ] **Step 3:** Contrast: measure every text/control pairing against its composite background in both themes; adjust light tokens until AA passes.
- [ ] **Step 4:** Emulate `prefers-reduced-motion: reduce`; confirm no slides or scales remain.
- [ ] **Step 5:** `npm run build && npm test && npm run lint` → PASS.
- [ ] **Step 6:** Commit `fix(design): audit fixes`.
