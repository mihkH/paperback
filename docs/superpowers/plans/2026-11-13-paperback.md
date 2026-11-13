# Paperback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Paperback, a mobile-first React web app that turns a paper URL or uploaded PDF into a structured document and reads it aloud (whole article or per paragraph), remembering progress on the device.

**Architecture:** Vite + React + TypeScript SPA that does parsing, storage and playback in the browser. One Vercel serverless function (`/api/fetch`) fetches remote pages and PDFs behind an access code. TTS is the browser's `speechSynthesis` by default, or OpenAI called directly from the browser with the user's own key.

**Tech Stack:** Vite, React 18, TypeScript (strict), React Router 6, Zustand, idb-keyval, @mozilla/readability, pdfjs-dist, react-zoom-pan-pinch, vite-plugin-pwa (injectManifest), CSS Modules, Vitest + React Testing Library + jsdom + fake-indexeddb, Vercel Node functions.

**Spec:** `docs/superpowers/specs/2026-11-13-paperback-design.md`. Read it before starting any task. Section references below (e.g. "spec 8.4") point into it.

## Global Constraints

- Mobile-first. Touch targets ≥ 44px. No horizontal page scroll except inside tables. Safe-area insets respected.
- Primary green around `#2E7D5B`. Orange accent around `#F28C28` for the Play button, the current-paragraph highlight and focus rings. Light and dark themes, WCAG AA contrast.
- The OpenAI key never goes to our server, is never logged, and lives only in `localStorage` under `pb:v1:openaiKey`.
- All `localStorage` keys are prefixed `pb:v1:`. IndexedDB keys: `paper:<id>` and `img:<paperId>:<blockId>`.
- `/api/fetch` requires header `X-Access-Code` matching one of the comma-separated `ACCESS_CODES` env var values.
- Fetch limits: 15 s timeout, 30 MB max body, max 5 redirects, 30 requests/min per access code. Honest user agent `Paperback/1.0`.
- OpenAI TTS: `POST https://api.openai.com/v1/audio/speech`, model `gpt-4o-mini-tts`, `response_format: "mp3"`, chunk text to ≤ 4000 chars at sentence boundaries. Default voice `coral`.
- Speed range 0.75×–2×, step 0.25, default 1×.
- Continuous mode skips sections whose heading matches `/^(references|bibliography|acknowledg(e)?ments?|author contributions|declaration of interests|competing interests|conflicts? of interest|supplementa(l|ry)( information| materials?)?)$/i` (after stripping leading numbering such as `5.`/`V.`). Single-paragraph play is never skipped.
- Every user-facing error is a plain-language sentence. No raw error codes are shown.
- Tests: `npm test` (Vitest) must pass at every commit, and `npm run lint` and `npm run typecheck` must be clean.

## Review Focus

1. **A page with no headings at all** (generic blog-like HTML, or a PDF with uniform font) should still give a readable document: one section titled "Article" holding all paragraphs. Test in Task 8 and Task 11.
2. **Re-importing a paper whose block IDs changed** while progress points to a missing `blockId`. The reader should open at the top without crashing and drop the stale progress. Test in Task 15.
3. **The browser storage quota is exceeded while saving a paper.** The user should see "Your device storage is full…", with no half-saved library entry. Test in Task 13.
4. **The OpenAI key becomes invalid or out of quota mid-playback** (401/429). Playback should pause on the current paragraph, show a clear message and offer to switch to the browser voice. Test in Task 5 (engine error mapping) and Task 7 (player pauses, keeps index).
5. **A scanned PDF with no text layer** should fail with "This PDF has no readable text (it may be a scan)". It must not save an empty paper. Test in Task 12.

---

### Task 1: Project scaffold, design tokens, app shell and routes

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `.eslintrc.cjs` (or `eslint.config.js`), `.prettierrc`, `index.html`, `.gitignore`
- Create: `src/main.tsx`, `src/app/App.tsx`, `src/app/routes.tsx`, `src/app/Layout.tsx`, `src/app/Layout.module.css`
- Create: `src/app/styles/tokens.css`, `src/app/styles/global.css`
- Create: `src/features/library/LibraryPage.tsx`, `src/features/reader/ReaderPage.tsx`, `src/features/settings/SettingsPage.tsx` (placeholders)
- Create: `src/test/setup.ts`
- Test: `src/app/App.test.tsx`

**Interfaces:**
- Produces: routes `/` → `LibraryPage`, `/read/:paperId` → `ReaderPage`, `/settings` → `SettingsPage`. `Layout` renders a green header with the title link "Paperback" and a settings link (aria-label "Settings"), then `<Outlet/>`.
- Produces: CSS tokens on `:root`: `--color-primary`, `--color-primary-strong`, `--color-accent`, `--color-accent-strong`, `--color-bg`, `--color-surface`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-highlight-bg`, `--radius`, `--space-1..6`, `--font-body`, `--font-ui`, `--tap-size: 44px`. Dark values under `[data-theme="dark"]` and `@media (prefers-color-scheme: dark)` for `:root:not([data-theme="light"])`.
- Produces: npm scripts `dev`, `build`, `preview`, `test`, `test:watch`, `lint`, `typecheck`.

- [ ] **Step 1: Scaffold with `npm create vite@latest . -- --template react-ts`, then install** `react-router-dom zustand idb-keyval` and dev deps `vitest @testing-library/react @testing-library/user-event @testing-library/jest-dom jsdom fake-indexeddb eslint prettier eslint-plugin-react-hooks @typescript-eslint/eslint-plugin @typescript-eslint/parser`. Configure Vitest in `vite.config.ts` (`environment: 'jsdom'`, `setupFiles: ['src/test/setup.ts']`). Setup imports `@testing-library/jest-dom/vitest` and `fake-indexeddb/auto`, and clears `localStorage` after each test.
- [ ] **Step 2: Write failing test `App.test.tsx`**

```tsx
it('renders the header and library at /', () => {
  render(<MemoryRouter initialEntries={['/']}><AppRoutes /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Paperback' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
});
it('renders settings page at /settings', () => {
  render(<MemoryRouter initialEntries={['/settings']}><AppRoutes /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
});
```

- [ ] **Step 3: Run `npm test`.** Expected: FAIL (`AppRoutes` not defined).
- [ ] **Step 4: Implement `AppRoutes` in `routes.tsx`** (exported separately from `App`, which wraps it in `BrowserRouter`), plus `Layout`, the tokens/global CSS and placeholder pages with `<h1>` headings "Library", "Reader", "Settings". Global CSS sets `body` background `var(--color-bg)` and colour `var(--color-text)`, includes `env(safe-area-inset-*)` padding on the layout, and body text at 18px with 1.6 line height.
- [ ] **Step 5: Run `npm test && npm run lint && npm run typecheck`.** Expected: all pass.
- [ ] **Step 6: Commit** `feat: scaffold app shell, routes and design tokens`.

---

### Task 2: Document model, IDs and storage layer

**Files:**
- Create: `src/lib/parsing/model.ts`, `src/lib/parsing/ids.ts`
- Create: `src/lib/storage/local.ts`, `src/lib/storage/papers.ts`
- Create: `src/features/library/libraryStore.ts`, `src/features/reader/progressStore.ts`, `src/features/settings/settingsStore.ts`
- Test: `src/lib/parsing/ids.test.ts`, `src/lib/storage/papers.test.ts`, `src/features/library/libraryStore.test.ts`, `src/features/reader/progressStore.test.ts`

**Interfaces:**
- Produces (`model.ts`): `Paper`, `Section`, `Block`, `ImageRef` exactly as spec 8.3 (including `origin`, `url?`, `fileName?`, `completeness`). Also:
  ```ts
  type Completeness = 'full' | 'abstract-only' | 'partial';
  type ParsedDoc = Pick<Paper,'sourceType'|'title'|'authors'|'journal'|'published'|'doi'|'completeness'|'sections'> & { pdfUrl?: string };
  type LibraryEntry = { id: string; title: string; origin: Paper['origin']; sourceType: Paper['sourceType'];
    completeness: Completeness; url?: string; fileName?: string; importedAt: string; lastOpenedAt: string; progressPct: number };
  function allBlocks(paper: Paper): { block: Block; section: Section }[];   // depth-first, document order
  function paragraphCount(paper: Paper): number;
  ```
  Section IDs are `s<index>` (depth-first, starting at 0). Block IDs are `s<sectionIndex>-b<blockIndex>`.
- Produces (`ids.ts`): `normalizeUrl(url: string): string` (lowercase host, drop `#hash`, drop `utm_*`/`fbclid`/`gclid` params, drop trailing `/` except at the root). `paperIdFromUrl(url: string): Promise<string>` and `paperIdFromBytes(buf: ArrayBuffer): Promise<string>` both return the first 16 hex chars of SHA-256 (`crypto.subtle`).
- Produces (`local.ts`): `readJSON<T>(key: string, fallback: T): T` (returns the fallback on missing or corrupt JSON), `writeJSON(key: string, value: unknown): void`, `removeKey(key: string): void`. `KEYS = { library: 'pb:v1:library', progress: 'pb:v1:progress', settings: 'pb:v1:settings', accessCode: 'pb:v1:accessCode', openaiKey: 'pb:v1:openaiKey' }`.
- Produces (`papers.ts`): `savePaper(p: Paper, images?: {key: string; blob: Blob}[]): Promise<void>` (images are written first and the paper last; if any write fails, everything already written for that paper is deleted before the error is rethrown). `getPaper(id): Promise<Paper | undefined>`, `deletePaper(id): Promise<void>` (also deletes every `img:<id>:*` key), `getImage(key): Promise<Blob | undefined>`, `clearAllPapers(): Promise<void>`. Throws `StorageFullError` (exported class) when the underlying error name is `QuotaExceededError`.
- Produces stores (Zustand, persisted manually via `local.ts`, not middleware, so the key format stays exact):
  - `useLibraryStore`: `{ entries: LibraryEntry[]; upsert(e: LibraryEntry): void; remove(id: string): void; clear(): void; touch(id: string): void }`. Entries are sorted by `lastOpenedAt` desc. `remove` and `clear` also call `deletePaper`/`clearAllPapers` and remove progress.
  - `useProgressStore`: `{ byPaper: Record<string, { blockId: string; updatedAt: string }>; set(paperId: string, blockId: string): void; get(paperId: string): {blockId:string;updatedAt:string} | undefined; clear(paperId: string): void; clearAll(): void }`.
  - `useSettingsStore`: `{ engine: 'browser' | 'openai'; openaiVoice: string; browserVoice: string | null; rate: number; readCaptions: boolean; theme: 'system'|'light'|'dark'; browserHintDismissed: boolean; openaiKey: string | null; set(patch: Partial<...>): void; forgetKey(): void }`. Defaults: `engine 'browser'`, `openaiVoice 'coral'`, `browserVoice null` (system default), `rate 1`, `readCaptions false`, `theme 'system'`, `browserHintDismissed false`. `forgetKey()` clears the key and sets `engine 'browser'`. `openaiKey` is persisted only under `KEYS.openaiKey`, never inside the settings object.

- [ ] **Step 1: Write failing tests.**
  - `ids.test.ts`: `normalizeUrl('HTTPS://Www.Cell.com/cell/fulltext/X?utm_source=a#sec1')` → `'https://www.cell.com/cell/fulltext/X'`. The same URL with and without `utm_source` gives the same `paperIdFromUrl`. The result matches `/^[0-9a-f]{16}$/`.
  - `papers.test.ts`: save then get returns an equal paper. `deletePaper` removes both `paper:<id>` and `img:<id>:s0-b1`. When the image store's set is mocked to throw `DOMException('', 'QuotaExceededError')` on the paper write, `savePaper` rejects with `StorageFullError`, and `getImage('img:p1:s0-b1')` is `undefined` afterwards.
  - `libraryStore.test.ts`: `upsert` twice with the same id keeps one entry. `remove(id)` removes the entry, the stored paper and its progress. The state survives re-reading from `localStorage` (call the store's `hydrate()` helper).
  - `progressStore.test.ts`: `set('p1','s2-b3')` persists under `pb:v1:progress`. `clear('p1')` removes it.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL (modules missing).
- [ ] **Step 3: Implement the files above.** Use `idb-keyval` `createStore('paperback', 'kv')`.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: document model, ids and on-device storage`.

---

### Task 3: Speakable text and playback queue builder

**Files:**
- Create: `src/lib/parsing/speechText.ts`
- Test: `src/lib/parsing/speechText.test.ts`

**Interfaces:**
- Consumes: `Paper`, `allBlocks` (Task 2).
- Produces:
  ```ts
  type SpeechItem = { blockId: string; sectionId: string; text: string };
  function toSpeakable(text: string): string;
  function isBackMatter(heading: string): boolean;               // uses the Global Constraints regex
  function buildQueue(paper: Paper, opts: { readCaptions: boolean }): SpeechItem[];   // continuous mode
  function buildSingle(paper: Paper, blockId: string): SpeechItem[];                  // single paragraph
  function splitForTts(text: string, max?: number): string[];    // default max 4000
  ```

- [ ] **Step 1: Write failing tests** (exact strings):
  - `toSpeakable('Cells divide [12], [3–5] rapidly¹² (Smith et al., 2020; Lee, 2019).')` → `'Cells divide rapidly.'`
  - `toSpeakable('See Fig. 2 and Figs. 3–4, as in Smith et al.')` → `'See Figure 2 and Figures 3–4, as in Smith and colleagues.'`
  - `toSpeakable('e.g. this, i.e. that')` → `'for example this, that is that'`
  - Collapses whitespace and removes the space before punctuation that's left after removing a citation.
  - `isBackMatter('5. References')`, `isBackMatter('Acknowledgments')`, `isBackMatter('Supplementary Information')` → true. `isBackMatter('Results')` → false.
  - `buildQueue` on a fixture paper (Introduction: 2 paragraphs + 1 figure; References: 1 paragraph):
    - with `readCaptions: false` → 2 items, the first text starts with `'Introduction. '`.
    - with `readCaptions: true` → 3 items, the caption item text starts with `'Figure 1. '`.
  - `buildSingle(paper, <references paragraph id>)` → 1 item (back matter isn't skipped), without the heading prefix.
  - `splitForTts('A. '.repeat(3000), 4000)` → every chunk ≤ 4000 chars, joined equal to the trimmed input. A single 5000-char "sentence" with no full stop is hard-split at the last space before 4000.
- [ ] **Step 2: Run `npm test -- speechText`.** Expected: FAIL.
- [ ] **Step 3: Implement.** Use regex passes in this order: bracket citations, superscript digits/ranges (`[¹²³⁴⁵⁶⁷⁸⁹⁰⁻–,]+`), parenthetical author-year citations (`\([^()]*\b(19|20)\d{2}[a-z]?\b[^()]*\)` containing `et al.` or a capitalised surname followed by a comma), abbreviation table, whitespace cleanup.
- [ ] **Step 4: Run `npm test -- speechText`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: speakable text and playback queue builder`.

---

### Task 4: Fetch service `/api/fetch`

**Files:**
- Create: `api/fetch.ts`, `api/_lib/safeUrl.ts`, `api/_lib/rateLimit.ts`, `api/_lib/errors.ts`
- Create: `vercel.json` (functions config only for now)
- Test: `api/_lib/safeUrl.test.ts`, `api/_lib/rateLimit.test.ts`, `api/fetch.test.ts`

**Interfaces:**
- Produces: `GET /api/fetch?url=<encoded>` with header `X-Access-Code`.
  - Success: `200`, the body is the upstream bytes, with headers `Content-Type` (upstream) and `X-Final-Url` (after redirects).
  - Errors: JSON `{ "error": <code> }` with status: `unauthorized` 401, `bad_url` 400, `blocked_address` 403, `unsupported_type` 415, `too_large` 413, `timeout` 504, `upstream_status` 502 (+ header `X-Upstream-Status`), `rate_limited` 429, `network` 502.
- Produces (`safeUrl.ts`): `isPublicIp(ip: string): boolean` (false for 0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.168/16, 224/4+, `::1`, `fc00::/7`, `fe80::/10`, `::ffff:` mapped private v4). `assertSafeUrl(raw: string, lookup: (host: string) => Promise<string[]>): Promise<URL>` throws `ApiError('bad_url' | 'blocked_address')`.
- Produces (`rateLimit.ts`): `createRateLimiter(limit: number, windowMs: number, now?: () => number): { hit(key: string): boolean }`.
- Handler: `export default async function handler(req: Request): Promise<Response>`, with an injectable `deps = { fetch, lookup, env }` for tests. Allowed content types: `text/html`, `application/xhtml+xml`, `application/pdf`, `image/*`. Follow redirects manually (`redirect: 'manual'`), re-running `assertSafeUrl` on each `Location`. Stream the body with a running byte count and abort past 30 MB. Use `AbortSignal.timeout(15000)`.

- [ ] **Step 1: Write failing tests.**
  - `isPublicIp`: `'8.8.8.8'` true; `'10.0.0.1'`, `'127.0.0.1'`, `'169.254.169.254'`, `'::1'`, `'::ffff:192.168.1.1'` false.
  - `assertSafeUrl('ftp://x')` → `bad_url`. A lookup returning `['10.0.0.5']` → `blocked_address`.
  - The rate limiter allows 30 hits in a window, the 31st returns false, and it allows again after `windowMs`.
  - Handler: no code → 401. Wrong code → 401. A valid code with an HTML upstream → 200 with `X-Final-Url`. A redirect to `http://127.0.0.1/` → 403. Upstream `application/zip` → 415. A 31 MB stream → 413. Upstream 403 → 502 with `X-Upstream-Status: 403`.
- [ ] **Step 2: Run `npm test -- api`.** Expected: FAIL.
- [ ] **Step 3: Implement.** One rate limiter instance per module (30/min, keyed by access code).
- [ ] **Step 4: Run `npm test -- api`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: access-code protected fetch service`.

---

### Task 5: Speech engines (OpenAI + browser) and playback spike

**Files:**
- Create: `src/lib/speech/SpeechEngine.ts`, `src/lib/speech/openaiEngine.ts`, `src/lib/speech/browserEngine.ts`, `src/lib/speech/mediaSession.ts`, `src/lib/speech/wakeLock.ts`
- Create: `src/features/player/SpikePage.tsx`
- Modify: `src/app/routes.tsx` (add the route `/dev/spike`, registered only when `import.meta.env.DEV` or `VITE_ENABLE_SPIKE=1`)
- Test: `src/lib/speech/openaiEngine.test.ts`, `src/lib/speech/browserEngine.test.ts`

**Interfaces:**
- Consumes: `SpeechItem`, `splitForTts` (Task 3).
- Produces:
  ```ts
  type SpeechErrorCode = 'auth' | 'quota' | 'network' | 'unsupported' | 'unknown';
  class SpeechError extends Error { code: SpeechErrorCode }
  interface SpeechEngineEvents { itemstart(index: number): void; end(): void; error(e: SpeechError): void; statechange(s: 'playing'|'paused'|'loading'|'idle'): void }
  interface SpeechEngine {
    play(items: SpeechItem[], startIndex: number): void;  // must be called from a user gesture the first time
    pause(): void; resume(): void; stop(): void;
    skipTo(index: number): void;
    setRate(rate: number): void;
    on<K extends keyof SpeechEngineEvents>(k: K, fn: SpeechEngineEvents[K]): () => void;
    readonly kind: 'browser' | 'openai';
  }
  function createOpenAIEngine(opts: { apiKey: string; voice: string; audio?: HTMLAudioElement; fetchImpl?: typeof fetch }): SpeechEngine;
  function createBrowserEngine(opts?: { synth?: SpeechSynthesis; voiceName?: string | null }): SpeechEngine;
  function setMediaSession(meta: { title: string; artist: string }, handlers: { play(): void; pause(): void; previoustrack(): void; nexttrack(): void }): void;
  ```
- OpenAI engine behaviour: one persistent `HTMLAudioElement`. For each item, request audio for each `splitForTts` chunk (body `{ model: 'gpt-4o-mini-tts', voice, input, response_format: 'mp3' }`, header `Authorization: Bearer <key>`) and play the chunks in order. When item *i* starts, start fetching item *i+1*. On `ended`, swap `audio.src` to the next object URL on the **same element** and call `play()`. Keep at most 3 object URLs alive, revoking older ones. `playbackRate` = rate. Map HTTP 401/403 → `auth`, 429 → `quota`, fetch rejection → `network`. On error, emit `error` and go to `paused` at the current index.
- Browser engine: splits each item into sentences and queues one utterance per sentence. `rate` maps to `utterance.rate`. `itemstart` fires on the first sentence of each item. Requests the wake lock while playing and releases it on pause/stop. If `speechSynthesis` is missing, `play` emits `error('unsupported')`.

- [ ] **Step 1: Write failing tests** (mock fetch, and a fake audio element firing `ended`):
  - Playing 3 items fires `itemstart` 0, 1, 2 then `end`. The fetch for item 1 is issued before item 0's `ended`.
  - All playback uses the same audio element instance (assert `audio.src` changed while the instance stayed the same).
  - A 4500-char item results in 2 fetch calls, each with `input.length ≤ 4000`.
  - A fetch 401 mid-queue (on item 1) → `error` with code `auth`, state `paused`, and no `itemstart(2)`. A fetch 429 → `quota`.
  - Browser engine with a fake `speechSynthesis`: 2 items of 2 sentences each → 4 `speak` calls, `itemstart` fired twice. No `speechSynthesis` → `unsupported`.
- [ ] **Step 2: Run `npm test -- speech`.** Expected: FAIL.
- [ ] **Step 3: Implement the engines, `mediaSession.ts` (no-op when `navigator.mediaSession` is missing) and `wakeLock.ts` (no-op when unsupported).**
- [ ] **Step 4: Run `npm test -- speech`.** Expected: PASS.
- [ ] **Step 5: Build `SpikePage`:** a key field (not persisted), a voice select, a "Play 5 paragraphs" button with hard-coded paragraphs of ~600 chars each, the current index display and Media Session wiring.
- [ ] **Step 6: Manual device check (gate before Task 15, the reader UI).** Run `npm run dev -- --host` and open on the phone over LAN (or deploy a preview). Check each of these:
  - **Android Chrome tab:** start, lock the screen, and confirm all 5 paragraphs play. Lock-screen next/previous work.
  - **Android installed PWA:** after Task 18. Re-check then.
  - **iPhone Safari tab** and **iPhone home-screen app:** run the same check.
  If iOS stops between paragraphs, apply the spec 8.13 fallback: in `openaiEngine`, join the next N items (≤ 4000 chars total) into one request, and fire `itemstart` from `timeupdate` using each item's share of the characters. Record the results in `docs/device-tests.md`.
- [ ] **Step 7: Commit** `feat: speech engines with lock-screen playback spike`.

---

### Task 6: Proxy client and access code

**Files:**
- Create: `src/lib/net/fetchClient.ts`, `src/features/access/accessStore.ts`, `src/features/access/AccessCodeDialog.tsx`
- Test: `src/lib/net/fetchClient.test.ts`, `src/features/access/AccessCodeDialog.test.tsx`

**Interfaces:**
- Consumes: `KEYS.accessCode` (Task 2), the API contract (Task 4).
- Produces:
  ```ts
  type FetchErrorCode = 'unauthorized'|'bad_url'|'blocked_address'|'unsupported_type'|'too_large'|'timeout'|'upstream_status'|'rate_limited'|'network';
  class FetchError extends Error { code: FetchErrorCode; upstreamStatus?: number }
  function fetchViaProxy(url: string, code: string): Promise<{ bytes: ArrayBuffer; contentType: string; finalUrl: string }>;
  function fetchImageObjectUrl(url: string, code: string): Promise<string>;  // for figures that block hotlinking
  useAccessStore: { code: string | null; setCode(c: string): void; clear(): void }
  <AccessCodeDialog open onSubmit(code) onCancel />
  ```

- [ ] **Step 1: Write failing tests.**
  - `fetchViaProxy` calls `/api/fetch?url=<encoded>` with the `X-Access-Code` header. A 401 JSON response → `FetchError('unauthorized')`. A 502 with `X-Upstream-Status: 403` → `code 'upstream_status'`, `upstreamStatus 403`. A rejected fetch → `network`.
  - Dialog: typing a code and pressing "Continue" calls `onSubmit('abc')`. An empty code disables the button.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: proxy client and access code entry`.

---

### Task 7: Player store (engine-independent queue and progress)

**Files:**
- Create: `src/features/player/playerStore.ts`, `src/features/player/engineFactory.ts`
- Test: `src/features/player/playerStore.test.ts`

**Interfaces:**
- Consumes: `SpeechEngine`, `createOpenAIEngine`, `createBrowserEngine`, `setMediaSession` (Task 5). `buildQueue`, `buildSingle` (Task 3). `useProgressStore`, `useSettingsStore`, `useLibraryStore.upsert` (Task 2).
- Produces:
  ```ts
  type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused';
  usePlayerStore: {
    paperId: string | null; mode: 'all' | 'single'; items: SpeechItem[]; index: number;
    status: PlayerStatus; currentBlockId: string | null; error: { code: SpeechErrorCode; message: string } | null;
    playAll(paper: Paper, fromBlockId?: string): void;   // starts at fromBlockId, or the first queue item at/after it
    playBlock(paper: Paper, blockId: string): void;
    toggle(): void; next(): void; previous(): void; stop(): void; setRate(r: number): void;
    switchToBrowserVoice(): void;                          // sets settings.engine='browser' and resumes at index
  }
  function getEngine(): SpeechEngine;   // engineFactory: cached per (engine, openaiKey, openaiVoice, browserVoice); recreated when they change. Uses openaiVoice for OpenAI and browserVoice for the browser.
  ```
- On `itemstart(i)` in mode `all`: set `index`/`currentBlockId`, call `progress.set(paperId, blockId)`, and update `progressPct` in the library entry (`round(100 * (paragraph position + 1) / paragraphCount)`). In mode `single`, progress isn't changed. `previous()` restarts the current item if it has played for more than 3 s, otherwise it goes back one item. The `error` message text comes from the map in Step 3.

- [ ] **Step 1: Write failing tests** (a fake engine implementing `SpeechEngine` that emits events on demand):
  - `playAll(paper)` → engine.play called with the `buildQueue` items, index 0. Emitting `itemstart(1)` sets `currentBlockId` to item 1's block and persists progress.
  - `playAll(paper, 's1-b0')` starts at the matching index. A block id that isn't in the queue (e.g. a figure) starts at the next paragraph after it.
  - `playBlock` → mode `single`, 1 item, and progress unchanged after `itemstart(0)`.
  - The engine emits `error('auth')` at index 2 → status `paused`, index stays 2, and `error.message` equals the auth message.
  - `switchToBrowserVoice()` → settings engine `browser`, and the new engine's play is called with the same items at index 2.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.** Error messages:
  - `auth`: "Your OpenAI key was rejected. Check it in Settings."
  - `quota`: "Your OpenAI account is out of credit or hit its limit."
  - `network`: "Couldn't reach the voice service. Check your connection."
  - `unsupported`: "This browser can't read aloud. Try Chrome or Safari."
  - `unknown`: "Playback stopped unexpectedly."
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: player store with progress tracking`.

---

### Task 8: Generic HTML parser, metadata and completeness

**Files:**
- Create: `src/lib/parsing/html/parseHtml.ts`, `src/lib/parsing/html/metadata.ts`, `src/lib/parsing/html/generic.ts`, `src/lib/parsing/html/blocks.ts`, `src/lib/parsing/completeness.ts`
- Create: `src/lib/parsing/html/types.ts` (`Extractor`)
- Create fixtures: `src/test/fixtures/html/generic-article.html` (headings + figure + table), `src/test/fixtures/html/no-headings.html`, `src/test/fixtures/html/abstract-only.html` (with `citation_pdf_url`)
- Test: `src/lib/parsing/html/parseHtml.test.ts`, `src/lib/parsing/completeness.test.ts`

**Interfaces:**
- Consumes: `ParsedDoc`, `Section`, `Block` (Task 2).
- Produces:
  ```ts
  type Extractor = { name: string; matches(url: URL, doc: Document): boolean; extract(doc: Document, baseUrl: string): ParsedDoc | null };
  function parseHtml(html: string, baseUrl: string, extractors?: Extractor[]): ParsedDoc;   // tries extractors in order, then generic
  function extractMetadata(doc: Document): { title?: string; authors: string[]; journal?: string; published?: string; doi?: string; pdfUrl?: string };
  function blocksFromElements(nodes: Element[], baseUrl: string, sectionIndex: number): Block[];   // shared by extractors
  function assessCompleteness(sections: Section[]): Completeness;
  ```
- Metadata comes from `citation_title`, `citation_author` (multiple), `citation_journal_title`, `citation_publication_date`/`citation_date`, `citation_doi`, `citation_pdf_url` (made absolute), with fallbacks to `og:title` and then `<title>`.
- `blocksFromElements`: `<p>` → paragraph (text = `textContent` normalised, skipping paragraphs < 20 chars that are only a figure/table reference); `<figure>` with an `<img>` → figure (`src` made absolute, `srcset` largest preferred, caption from `<figcaption>`, label = leading `Figure N`/`Fig. N`); `<table>` (or a figure containing a table) → table (`html` = sanitised outerHTML: only `table, thead, tbody, tr, th, td, caption, sup, sub, b, i, em, strong` and the `colspan`/`rowspan` attributes kept).
- Generic: run Readability on a cloned document, then walk the content splitting on `h1–h4` (`h2` → level 1, `h3` → 2, `h4` → 3. If the doc has no `h2`, shift the levels up one). Content before the first heading goes into a section titled "Abstract" if `extractMetadata` or a nearby `class/id` contains "abstract", otherwise "Article". **With no headings, everything goes into one section titled "Article".**
- `assessCompleteness`: count text from paragraphs in non-abstract, non-back-matter sections. Result: `full` if ≥ 3000 chars and ≥ 2 such sections; `abstract-only` if < 1500 chars; `partial` otherwise.

- [ ] **Step 1: Write failing tests.**
  - The generic fixture → title from `citation_title`, 2 authors, sections `['Abstract','Introduction','Results','References']`, Results contains 1 figure with an absolute `image.url` and 1 table whose `html` has no `<script>` or `onclick`.
  - The no-headings fixture → exactly 1 section titled "Article" with ≥ 3 paragraphs.
  - The abstract-only fixture → `completeness 'abstract-only'`, `pdfUrl` absolute.
  - `assessCompleteness` boundary values: 2999 chars in 2 sections → `partial`; 3000 → `full`; 1499 → `abstract-only`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Install `@mozilla/readability` and implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: generic HTML paper parser with completeness check`.

---

### Task 9: Site-specific extractors, first set

**Files:**
- Create: `src/lib/parsing/html/extractors/index.ts` (ordered registry `EXTRACTORS: Extractor[]`)
- Create: `src/lib/parsing/html/extractors/pmc.ts` (PMC + Europe PMC), `arxiv.ts` (arxiv.org/html and ar5iv), `nature.ts` (nature.com, link.springer.com, biomedcentral), `elsevier.ts` (cell.com, sciencedirect.com, thelancet.com)
- Create fixtures: one saved page per extractor in `src/test/fixtures/html/sites/` (save real open-access pages; for Cell, save an open-access Cell article).
- Test: `src/lib/parsing/html/extractors/extractors.test.ts`

**Interfaces:**
- Consumes: `Extractor`, `blocksFromElements`, `extractMetadata` (Task 8).
- Produces: `EXTRACTORS`, used by default in `parseHtml` when no list is passed (update `parseHtml`'s default parameter).

- [ ] **Step 1: Save the fixtures** (strip `<script>` tags to keep the files small). For each, write down the expected section headings in the test.
- [ ] **Step 2: Write failing tests.** For each fixture: `matches` is true for its URL and false for the others. `parseHtml(fixture, url)` gives the expected section headings in order, the expected figure count, ≥ 1 table where the page has one, and no paragraph containing "Download PDF", "Open in new tab" or "View Large Image".
- [ ] **Step 3: Run the tests.** Expected: FAIL.
- [ ] **Step 4: Implement each extractor.** Select the article body container, nested `<section>`s with their heading element, figure containers and table wrappers. Return `null` if the body container isn't found (so the generic parser runs).
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: extractors for PMC, arXiv, Nature/Springer, Elsevier/Cell`.

### Task 10: Site-specific extractors, second set

**Files:**
- Create: `src/lib/parsing/html/extractors/biorxiv.ts` (bioRxiv/medRxiv), `plos.ts`, `wiley.ts`, `mdpi.ts`, `frontiers.ts`. Register them in `index.ts`.
- Fixtures and tests: same pattern as Task 9, in the same test file.

- [ ] **Step 1: Save the fixtures and write failing tests** (same assertions as Task 9).
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: extractors for bioRxiv, PLOS, Wiley, MDPI, Frontiers`.

---

### Task 11: PDF layout heuristics (pure)

**Files:**
- Create: `src/lib/parsing/pdf/layout.ts`, `src/lib/parsing/pdf/types.ts`
- Test: `src/lib/parsing/pdf/layout.test.ts` (synthetic text items built by a small helper in the test)

**Interfaces:**
- Produces:
  ```ts
  type PdfTextItem = { str: string; x: number; y: number; w: number; h: number; fontName: string; fontSize: number; bold: boolean };
  type PdfPageText = { pageNumber: number; width: number; height: number; items: PdfTextItem[] };
  type CaptionHit = { kind: 'figure' | 'table'; label: string; caption: string; pageNumber: number; bbox: { x: number; y: number; w: number; h: number }; sectionIndex: number; blockIndex: number };
  function layoutToDocument(pages: PdfPageText[]): { title: string; authors: string[]; sections: Section[]; captions: CaptionHit[] };
  ```
  Figure/table blocks are emitted into `sections` at the caption's position, with `image: { type: 'blob', key: 'img:<paperId>:<blockId>' }`, where the paperId placeholder is the literal `__PAPER__` (Task 12 replaces it).
- Pipeline:
  1. Drop header/footer lines: a line whose normalised text (digits → `#`) appears in the top or bottom 8% of the page on ≥ 50% of pages.
  2. Detect two columns per page: if ≥ 30% of lines start right of `width * 0.45` and few lines span the middle gutter, order the left column before the right.
  3. Group items into lines (same baseline ± 2 units), then into paragraphs (vertical gap > 1.5 × median line spacing, or first-line indent > 1.5 × median char width).
  4. Fix hyphenation: remove a trailing `-` when the next line starts lowercase.
  5. Body font size = the mode across items. A line is a heading if (font size ≥ body × 1.15 or bold) and length < 120 chars and it doesn't end with `.`, or if it matches `/^(\d+(\.\d+)*|[IVX]+)\.?\s+[A-Z]/` and is shorter than 80 chars, or if it matches the known-names list (Abstract, Introduction, Background, Methods, Materials and Methods, Results, Discussion, Conclusion(s), References, Acknowledg(e)ments).
  6. Caption = a paragraph starting `/^(Figure|Fig\.?|Table)\s*\d+/i`.
  7. Title = the largest-font line(s) on page 1 above the first heading. Authors = the next line(s) before "Abstract", split on `,`/`and`, with trailing digits and symbols removed.
  8. No headings → one "Article" section.

- [ ] **Step 1: Write failing tests** with synthetic pages:
  - A repeated footer "Page 1"/"Page 2" on every page is removed.
  - Two-column page: the left column text comes before the right column text in the output.
  - `"signal-"` + `"ing pathways"` → `"signaling pathways"`.
  - Headings "1 Introduction" and a 14pt "Results" (body 10pt) become sections. A 10pt sentence ending in `.` doesn't.
  - "Figure 2. Cells under stress" produces a figure block plus a `CaptionHit` with `label 'Figure 2'` and the right `pageNumber`.
  - Uniform font with no numbered lines → 1 section titled "Article".
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: PDF layout heuristics`.

---

### Task 12: PDF extraction with pdf.js and figure snapshots

**Files:**
- Create: `src/lib/parsing/pdf/extractPdf.ts`, `src/lib/parsing/pdf/snapshot.ts`
- Create fixtures: `src/test/fixtures/pdf/two-column.pdf` (a small open-access paper), `src/test/fixtures/pdf/scanned.pdf` (an image-only page)
- Test: `src/lib/parsing/pdf/extractPdf.test.ts`

**Interfaces:**
- Consumes: `layoutToDocument` (Task 11), `ParsedDoc` (Task 2).
- Produces:
  ```ts
  class PdfNoTextError extends Error {}
  function extractPdf(bytes: ArrayBuffer, opts: { paperId: string; onProgress?(page: number, total: number): void; renderImages?: boolean }):
    Promise<{ doc: ParsedDoc; images: { key: string; blob: Blob }[] }>;
  function snapshotRegion(page: PDFPageProxy, bbox: { x: number; y: number; w: number; h: number }, scale?: number): Promise<Blob>;  // JPEG quality 0.85
  ```
- pdf.js runs its parsing in its own worker (`GlobalWorkerOptions.workerPort = new Worker(new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url), { type: 'module' })`). That satisfies the spec 8.5 "Web Worker" requirement. Our layout pass is cheap and runs on the main thread.
- Map text items to `PdfTextItem` (`transform[4]`, `transform[5]` → x, y. Font size from `Math.hypot(transform[2], transform[3])`. `bold` if the font name contains `Bold`/`Black`/`Semibold`).
- If the total extracted text is < 200 chars → throw `PdfNoTextError`.
- Crop area: for a figure, from the caption's top up to the previous text block above it in the same column (or the page top), at full column width. For a table, the caption plus the region below it down to the next paragraph gap of > 3 line heights. If the computed region is < 15% of the page height, use the whole page. Render scale 2. Replace `__PAPER__` in block image keys with `opts.paperId`.
- Metadata: if `info.Title` is present and longer than 10 chars, prefer it over the layout title. Get a DOI with `/10\.\d{4,9}\/[^\s"<>]+/` from the first page's text.
- `completeness` uses `assessCompleteness`.

- [ ] **Step 1: Write failing tests** (run with `renderImages: false` in jsdom. Canvas rendering is covered by the manual check in Task 14):
  - two-column.pdf → title is non-empty, ≥ 3 sections including "Introduction", the figure block count equals the number of "Figure N" captions in the PDF, and `images` is empty when `renderImages: false`.
  - scanned.pdf → rejects with `PdfNoTextError`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Install `pdfjs-dist` and implement.** Use the legacy build in tests if needed (`pdfjs-dist/legacy/build/pdf.mjs`).
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: PDF extraction with figure snapshots`.

---

### Task 13: Import pipeline (URL or file)

**Files:**
- Create: `src/features/import/importPaper.ts`, `src/features/import/importErrors.ts`, `src/features/import/useImport.ts`
- Test: `src/features/import/importPaper.test.ts`

**Interfaces:**
- Consumes: `fetchViaProxy`, `FetchError` (Task 6), `parseHtml` (Tasks 8–10), `extractPdf`, `PdfNoTextError` (Task 12), `savePaper`, `getPaper`, `StorageFullError` (Task 2), `paperIdFromUrl`, `paperIdFromBytes`, `useLibraryStore` (Task 2), `useAccessStore` (Task 6).
- Produces:
  ```ts
  type ImportStage = 'fetching' | 'parsing' | 'saving';
  type ImportErrorCode = 'needs_code' | 'blocked' | 'not_found' | 'unsupported' | 'no_text' | 'not_a_paper' | 'too_large' | 'network' | 'storage_full' | 'rate_limited';
  class ImportError extends Error { code: ImportErrorCode; offerUpload: boolean }
  function importFromUrl(url: string, opts?: { force?: boolean; onStage?(s: ImportStage): void }): Promise<{ paper: Paper; existed: boolean }>;
  function importFromFile(file: File | Blob, opts?: { fileName?: string; force?: boolean; onStage?(s: ImportStage): void }): Promise<{ paper: Paper; existed: boolean }>;
  function importErrorMessage(e: ImportError): string;
  function useImport(): { run(input: { url: string } | { file: File }, force?: boolean): Promise<Paper | null>; stage: ImportStage | null; error: ImportError | null; existing: Paper | null; reset(): void };
  ```
- Flow (URL): compute the id. If it exists and isn't forced → return `{existed: true}`. Fetch, then detect PDF by content type `application/pdf` or the bytes starting with `%PDF-`. For HTML, decode with the `charset` from the content type or `<meta charset>` and parse. If the completeness isn't `full` and `pdfUrl` is set, fetch and parse the PDF. Use the PDF result if its completeness ranks higher (`full` > `partial` > `abstract-only`), otherwise keep the HTML result. If a paper has 0 paragraphs → `not_a_paper`. Save and `upsert` the library entry.
- Error mapping: `unauthorized` → `needs_code`; `upstream_status` 401/402/403/451 or `blocked_address` → `blocked` (offerUpload); upstream 404 → `not_found`; `unsupported_type` → `unsupported`; `too_large` → `too_large`; `rate_limited` → `rate_limited`; `timeout`/`network` → `network`; `PdfNoTextError` → `no_text`; `StorageFullError` → `storage_full`. `offerUpload` is true for `blocked`, `not_found`, `network` and `not_a_paper`.
- Messages (exact):
  - `needs_code`: "Enter your access code to import from links."
  - `blocked`: "This site blocked automated access. Open the link in your browser, download the PDF there, then upload it here."
  - `not_found`: "That page wasn't found."
  - `unsupported`: "That link isn't a web page or PDF."
  - `no_text`: "This PDF has no readable text (it may be a scan)."
  - `not_a_paper`: "This doesn't look like a paper."
  - `too_large`: "That file is too large (over 30 MB)."
  - `network`: "Couldn't reach that site. Check your connection and try again."
  - `storage_full`: "Your device storage is full. Remove some papers from your library and try again."
  - `rate_limited`: "Too many imports in a short time. Wait a minute and try again."

- [ ] **Step 1: Write failing tests** (mock `fetchViaProxy`, `extractPdf`, storage):
  - An HTML URL gives a saved paper, a library entry, `existed: false`. A second call gives `existed: true` without fetching. With `force`, it fetches again.
  - An abstract-only HTML with `pdfUrl` whose PDF is `full` → `sourceType 'pdf'`, `completeness 'full'`, `url` the original page URL.
  - Upstream 403 → `ImportError('blocked')`, `offerUpload: true`.
  - `savePaper` throws `StorageFullError` → `ImportError('storage_full')`, and there is no library entry.
  - `importFromFile` with the same bytes twice → `existed: true` the second time, and `origin 'upload'` with `fileName` set.
  - An unauthorized proxy response → `needs_code`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: import pipeline for links and uploaded PDFs`.

---

### Task 14: Library page

**Files:**
- Modify: `src/features/library/LibraryPage.tsx`
- Create: `src/features/library/AddPaperForm.tsx`, `src/features/library/PaperList.tsx`, `src/features/library/PaperListItem.tsx`, `src/features/library/ImportStatus.tsx`, `src/features/library/StorageUsage.tsx`, plus `*.module.css`
- Create: `src/components/ui/Button.tsx`, `IconButton.tsx`, `ConfirmDialog.tsx`, `Toast.tsx`, `Spinner.tsx`, `ProgressBar.tsx`, plus `*.module.css`
- Create: `src/lib/platform.ts` (`isIOS(): boolean`, `isStandalone(): boolean`)
- Test: `src/features/library/LibraryPage.test.tsx`

**Interfaces:**
- Consumes: `useImport` (Task 13), `useLibraryStore` (Task 2), `AccessCodeDialog`, `useAccessStore` (Task 6).
- Produces the UI per spec 8.10 `/`:
  - URL field (label "Paper link") with a "Paste" button (if `navigator.clipboard.readText` exists) and an "Add" button. An "Upload PDF" button opens a hidden `<input type="file" accept="application/pdf,.pdf">`. On desktop, the page also accepts a dropped PDF.
  - On iOS, a hint under Upload: "On iPhone: tap Upload PDF → Choose from Files."
  - Import status: the stage text ("Fetching…", "Reading the paper…", "Saving…"), or the error message plus, when `offerUpload`, an "Upload the PDF instead" button. `needs_code` opens `AccessCodeDialog`, then retries.
  - If the paper already exists: "Already in your library" with "Open" and "Import again" buttons.
  - List items: title, source (host or file name), a "Abstract only" badge when it applies, a progress bar (`progressPct`), and relative last-opened time. Tapping one opens `/read/:id`. A menu button (aria-label "More options for <title>") offers "Remove". Remove asks to confirm with "Remove "<title>" and its reading position from this device?".
  - Footer: "Storage used: X MB" (from `navigator.storage.estimate`, hidden if unsupported) and "Clear all", which asks to confirm with "Remove all papers and reading positions from this device?".
  - Empty state: "No papers yet. Paste a link to a paper or upload a PDF."
- On a successful import, navigate to `/read/:id`.

- [ ] **Step 1: Write failing tests** (mock `useImport`):
  - The empty state text is shown.
  - Entering a URL and pressing Add calls `run({url})`, and on success navigates to `/read/<id>`.
  - Error `blocked` shows the message and an "Upload the PDF instead" button, and clicking it opens the file input.
  - Remove → confirm → the entry is gone. Cancel keeps it.
  - Clear all → confirm → the list is empty.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.** The Play/Add primary button is orange (`--color-accent`), and the header and progress use green.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Manual check** on a phone width (360×740) in devtools: no horizontal scroll, tap targets ≥ 44px. Import one HTML link and one PDF upload, and confirm figure snapshots appear (this covers the canvas path from Task 12).
- [ ] **Step 6: Commit** `feat: library page with import, upload and removal`.

---

### Task 15: Reader page

**Files:**
- Modify: `src/features/reader/ReaderPage.tsx`
- Create: `src/features/reader/PaperHeader.tsx`, `CompletenessBanner.tsx`, `ContentsSheet.tsx`, `SectionView.tsx`, `ParagraphBlock.tsx`, `FigureBlock.tsx`, `TableBlock.tsx`, `ResumePrompt.tsx`, `BackToCurrentChip.tsx`, `useFollowCurrent.ts`, `usePaper.ts`, plus `*.module.css`
- Create: `src/components/ui/Sheet.tsx`
- Test: `src/features/reader/ReaderPage.test.tsx`

**Interfaces:**
- Consumes: `getPaper` (Task 2), `useProgressStore`, `useLibraryStore.touch` (Task 2), `usePlayerStore` (Task 7), `getImage` (Task 2).
- Produces:
  - `usePaper(id): { paper: Paper | undefined; loading: boolean }`. A missing paper shows "This paper isn't in your library any more." with a link back.
  - Each paragraph element has `id={blockId}` and `data-current` when `currentBlockId === blockId`. The current paragraph gets a 4px orange left border plus `--color-highlight-bg`.
  - The paragraph play button has aria-label "Play this paragraph" and calls `playBlock(paper, blockId)`.
  - A section heading row has a "Play from here" button that calls `playAll(paper, firstParagraphId)`.
  - The "Play all" button (orange) calls `playAll(paper, resumeBlockId ?? undefined)`.
  - `ResumePrompt`: if progress exists **and its blockId exists in the paper**, show "Continue from <section heading> ¶<n>" with "Continue" (scroll there + `playAll` from it) and "Start over" buttons. If the progress blockId isn't found, call `progress.clear(id)` and show nothing.
  - `useFollowCurrent`: scroll the current paragraph into view (`block: 'center'`, smooth unless `prefers-reduced-motion`) when it changes, unless the user has scrolled manually within the last 4 s. In that case, show `BackToCurrentChip` ("Back to current").
  - `ContentsSheet`: a list of sections (indented by level) that scrolls to a section and closes.
  - `FigureBlock`/`TableBlock`: an inline thumbnail or table (HTML tables in a horizontally scrollable wrapper) plus the caption. Tapping either opens the viewer (Task 17) through an `onOpenMedia(blockId)` prop. Blob images load via `getImage` and `URL.createObjectURL`, revoked on unmount.
  - Calls `touch(id)` on open.

- [ ] **Step 1: Write failing tests** (seed a paper with `savePaper`, mock the player store actions):
  - It renders the title, the section headings and the paragraphs. `CompletenessBanner` with text "Only the abstract was available. Upload the PDF to get the full paper." appears for `abstract-only` (with a link to `/`).
  - Clicking "Play this paragraph" on paragraph 2 → `playBlock(paper, 's1-b1')`.
  - Progress `s1-b1` → the prompt "Continue from Introduction ¶2". Continue → `playAll(paper, 's1-b1')`.
  - Progress `s9-b9` (stale) → no prompt, and `progress.get(id)` is `undefined` afterwards.
  - Setting the player's `currentBlockId` to `s1-b0` → that paragraph has `data-current`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: reader page with per-paragraph play and resume`.

---

### Task 16: Player bar

**Files:**
- Create: `src/features/player/PlayerBar.tsx`, `src/features/player/PlayerBar.module.css`, `src/features/player/SpeedControl.tsx`
- Modify: `src/features/reader/ReaderPage.tsx` (render `PlayerBar` fixed at the bottom, and pad the content by its height)
- Test: `src/features/player/PlayerBar.test.tsx`

**Interfaces:**
- Consumes: `usePlayerStore` (Task 7), `useSettingsStore` (Task 2), `Paper` (for labels).
- Produces: `<PlayerBar paper={paper} />` with buttons "Previous paragraph", "Play"/"Pause" (orange, 56px), "Next paragraph", and the speed control (cycles 0.75 → 1 → 1.25 → 1.5 → 1.75 → 2 → 0.75, label like `1.25×`). The position text is "<section heading> · ¶ <n> of <count in section>". When nothing is playing, it reads "Ready". `aria-live="polite"` region announces "Playing"/"Paused". When the player has an error, an inline message appears with the message text. For `auth`/`quota`, a "Use browser voice" button calls `switchToBrowserVoice()`. With the browser engine while playing, a one-time hint appears (dismissable, sets `browserHintDismissed`): "Keep the screen on. The browser voice may stop when the phone locks. Add an OpenAI key in Settings for lock-screen playback."

- [ ] **Step 1: Write failing tests:**
  - Status `playing` shows the "Pause" button, and clicking it calls `toggle`.
  - Speed button text `1×`, click → `setRate(1.25)` and text `1.25×`.
  - Error `quota` shows the message and "Use browser voice", and clicking it calls `switchToBrowserVoice`.
  - The position text for item `s1-b1` in a section with 3 paragraphs → "Introduction · ¶ 2 of 3".
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.** Wire up `setMediaSession` with the paper title and current section when playback starts.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: player bar with speed and error recovery`.

---

### Task 17: Figure and table viewer

**Files:**
- Create: `src/features/viewer/MediaViewer.tsx`, `src/features/viewer/MediaViewer.module.css`, `src/features/viewer/useMediaSrc.ts`
- Modify: `src/features/reader/ReaderPage.tsx` (keep `openMediaId` state and render the viewer)
- Test: `src/features/viewer/MediaViewer.test.tsx`

**Interfaces:**
- Consumes: figure/table blocks (Task 2), `getImage` (Task 2), `fetchImageObjectUrl` (Task 6), `useAccessStore` (Task 6).
- Produces: `<MediaViewer items={(FigureBlock | TableBlock)[]} startIndex={number} onClose={() => void} />`. A full-screen dialog (`role="dialog"`, `aria-modal`, focus trapped, Esc closes) that uses `react-zoom-pan-pinch` (`TransformWrapper` with `minScale 1`, `maxScale 6`, `doubleClick` zoom step 1.5). Buttons: "Zoom in", "Zoom out", "Reset zoom", "Close", "Previous figure", "Next figure" (disabled at the ends), and the label "2 of 5". A collapsible caption (starts expanded on desktop, collapsed on phone width < 600px). Swiping down by more than 120px at scale 1 closes it. HTML tables render as the sanitised table inside the zoom area.
- `useMediaSrc(image: ImageRef)`: blob → object URL. Remote → the URL directly. On the `<img>` `onError`, retry once through `fetchImageObjectUrl` (only if an access code exists). If that fails too, show "Image couldn't be loaded" with a link to the original.

- [ ] **Step 1: Write failing tests:**
  - It opens at `startIndex 1` showing "2 of 3" and that figure's caption. "Next figure" → "3 of 3", and Next is disabled.
  - The Esc key and the Close button both call `onClose`.
  - A remote image `onError` → `fetchImageObjectUrl` called once, and the img `src` becomes the returned URL.
  - A table item renders a `<table>` inside the dialog.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Install `react-zoom-pan-pinch` and implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: zoomable figure and table viewer`.

---

### Task 18: Settings page

**Files:**
- Modify: `src/features/settings/SettingsPage.tsx`
- Create: `src/features/settings/VoiceSettings.tsx`, `OpenAIKeyField.tsx`, `ReadingSettings.tsx`, `AccessCodeSettings.tsx`, `costEstimate.ts`, plus `*.module.css`
- Create: `src/app/useTheme.ts` (applies `data-theme` on `<html>` from settings)
- Test: `src/features/settings/SettingsPage.test.tsx`, `src/features/settings/costEstimate.test.ts`

**Interfaces:**
- Consumes: `useSettingsStore` (Task 2), `getEngine`/the engines (Tasks 5, 7), `useAccessStore` (Task 6).
- Produces:
  - Voice engine radio: "Browser voice (free, keep the screen on)" / "OpenAI voice (your own key, works with the screen locked)". The OpenAI option is disabled until a key is saved.
  - `OpenAIKeyField`: a password input labelled "OpenAI API key", "Save", "Show/Hide", "Test voice" (speaks "This is Paperback. Your voice is working." with the current settings, and shows the mapped error message if it fails), and "Forget key" (confirm, then `forgetKey()`, switching the engine to `browser`). The help text (exact): "Your key is stored only in this browser and is sent directly to OpenAI, never to Paperback's server. Create a separate key just for Paperback and set a monthly budget limit in your OpenAI account."
  - OpenAI voice select (`openaiVoice`): `alloy, ash, ballad, coral, echo, fable, nova, onyx, sage, shimmer, verse`. Browser voice select (`browserVoice`) lists the English voices from `speechSynthesis.getVoices()` first, plus "System default" (`null`).
  - Speed slider 0.75–2 step 0.25. The "Read figure and table captions" toggle. Theme: System/Light/Dark.
  - Access code: shows "Access code saved" with "Change" and "Remove".
  - `estimateCost(chars: number): number`, US dollars at `0.015` per 1,000 characters (the `gpt-4o-mini-tts` estimate), shown as "About $0.60 for a 40,000-character paper". The rate is kept in one constant `TTS_USD_PER_1K_CHARS`.

- [ ] **Step 1: Write failing tests:**
  - Saving a key stores it under `pb:v1:openaiKey` and enables the OpenAI option. "Forget key" → confirm → the key is removed and the engine is `browser`.
  - "Test voice" with a mocked engine error `auth` shows "Your OpenAI key was rejected. Check it in Settings."
  - Theme Dark sets `document.documentElement.dataset.theme === 'dark'`.
  - `estimateCost(40000)` → `0.6`.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: settings for voice, key, reading and theme`.

---

### Task 19: PWA, share target, CSP and offline

**Files:**
- Modify: `vite.config.ts` (add `VitePWA({ strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts', manifest: {...} })`)
- Create: `src/sw.ts`, `src/features/import/useSharedImport.ts`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/maskable-512.png`, `public/icons/apple-touch-icon.png`
- Modify: `vercel.json` (security headers, SPA rewrite), `index.html` (theme-color `#2E7D5B`, apple-touch-icon, `apple-mobile-web-app-capable`)
- Modify: `src/features/library/LibraryPage.tsx` (call `useSharedImport`)
- Test: `src/features/import/useSharedImport.test.tsx`

**Interfaces:**
- Manifest: `name 'Paperback'`, `short_name 'Paperback'`, `theme_color '#2E7D5B'`, `background_color` = the light `--color-bg`, `display 'standalone'`, `start_url '/'`, icons above, and
  ```json
  "share_target": { "action": "/share-target", "method": "POST", "enctype": "multipart/form-data",
    "params": { "title": "title", "text": "text", "url": "url", "files": [{ "name": "pdf", "accept": ["application/pdf", ".pdf"] }] } }
  ```
- `sw.ts`: precache the app shell (`precacheAndRoute(self.__WB_MANIFEST)`) with a navigation fallback to `/index.html`. On `POST /share-target`, read the formData: if there's a `pdf` file, store it in IndexedDB (`idb-keyval` same store, key `pending-share`) and redirect `303` to `/?shared=file`. Otherwise take the first `http(s)` URL found in `url`, `text` or `title` and redirect to `/?shared=url&u=<encoded>`.
- `useSharedImport()`: on mount, reads the `shared` query param. For `file` it takes `pending-share`, deletes it, and runs `run({file})`. For `url` it runs `run({url: u})`. Then it clears the query string with `history.replaceState`.
- `vercel.json` headers for all routes:
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' blob:; connect-src 'self' https://api.openai.com; worker-src 'self' blob:; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
  - `Referrer-Policy: no-referrer`
  - `X-Content-Type-Options: nosniff`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - A rewrite of `/((?!api/).*)` → `/index.html`.

- [ ] **Step 1: Write failing tests for `useSharedImport`:**
  - With `?shared=url&u=https%3A%2F%2Farxiv.org%2Fabs%2F1234`, `run` is called with `{url: 'https://arxiv.org/abs/1234'}` and the query is cleared.
  - With `?shared=file` and a Blob at `pending-share`, `run` is called with a file, and `pending-share` is deleted.
- [ ] **Step 2: Run the tests.** Expected: FAIL.
- [ ] **Step 3: Implement** the hook, the service worker, the manifest, the icons (a green rounded square with an orange play-triangle-on-page mark, generated as PNGs) and the headers.
- [ ] **Step 4: Run `npm test && npm run build`.** Expected: tests pass, the build outputs `sw.js` and `manifest.webmanifest`.
- [ ] **Step 5: Run `npm run preview` and check:** Lighthouse "Installable" passes, there are no CSP violations in the console while importing, reading and playing with an OpenAI key, and a saved paper opens offline (devtools Offline).
- [ ] **Step 6: Commit** `feat: installable PWA with Android share target and security headers`.

---

### Task 20: Deployment, README and device test pass

**Files:**
- Modify: `README.md`
- Modify/Create: `docs/device-tests.md`

- [ ] **Step 1: Write the README:**
  - What Paperback is.
  - Local development (`npm i`, `npm run dev`; `vercel dev` to run `/api/fetch` locally with `ACCESS_CODES=dev`).
  - Deploying to Vercel (import the repo, set `ACCESS_CODES`, deploy).
  - How to add or revoke an access code.
  - How users get an OpenAI key and set a budget.
  - Known limits: paywalls and bot protection, use upload instead; iOS has no share target; the browser voice may stop when the phone locks.
- [ ] **Step 2: Deploy a preview** (`vercel deploy`), with `ACCESS_CODES` set.
- [ ] **Step 3: Device test pass** on the preview, recorded in `docs/device-tests.md` as a table (device × check × result):
  - Android Chrome tab and installed PWA:
    - import an arXiv link, a PMC link and the Cell example link (expect "blocked" or abstract-only and the upload offer)
    - upload a PDF through "Share → Paperback"
    - OpenAI voice through 10+ paragraphs with the screen locked, with lock-screen controls working
    - resume after closing the app
    - figure pinch-zoom
    - remove a paper, then clear all
  - iPhone Safari tab and home-screen app: the same checks, except the upload goes through Files.
  - Desktop Chrome: import, play and the viewer.
- [ ] **Step 4: Fix any failures as new commits with tests where possible.**
- [ ] **Step 5: Commit** `docs: README and device test results`.
