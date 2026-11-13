# Paperback — Design

Date: 2026-11-13
Status: Draft for approval

## 1. Intent

Paperback reads scientific papers aloud. A user pastes a link to a paper (any publisher, e.g.
`https://www.cell.com/cell/fulltext/S0092-8674(26)01327-9`, an arXiv page, or a direct PDF link), and
Paperback turns it into a clean, structured reading view (sections, paragraphs, figures, tables)
that can be listened to.

**Why:** the main use is listening on the move, with the phone in a pocket. That one fact
drives most decisions: playback has to keep going with the screen locked (when a cloud voice is
configured), resuming exactly where you stopped matters, and the UI is designed for phones first.

**Users:** the owner plus other people. There are no accounts. Each user's library, progress and
API key stay on their own device.

## 2. Goals

1. Paste any paper URL (HTML page or PDF), or upload a PDF, and get a structured document: title, authors, sections
   (with nesting), paragraphs, figures, tables.
2. **Read back** either the whole article (continuous, from the current position onward) or a single
   paragraph (a play button on each paragraph that plays that paragraph only).
3. Persist on the device: every processed paper, and the exact position (paragraph) where the user
   left off. Reopening a paper offers "Continue from <section> ¶n".
4. Let the user remove papers from storage, one at a time or all at once.
5. Figures and tables can be opened full-screen, zoomed (pinch / double-tap / buttons) and panned.
6. Mobile-friendly first, works well on desktop too.
7. Visual identity: a nice green as primary colour, orange as contrast/accent colour.

## 3. Non-goals

- User accounts, login, cloud sync between devices, server-side storage of papers.
- Bypassing paywalls or logins. If a publisher only serves the abstract, that is what we get.
- Summaries, translation, annotations, highlights, notes (possible later, not now).
- Native iOS/Android apps (the web app is installable as a PWA instead).

## 4. Anti-goals (failure even if it "works")

- With the OpenAI voice, playback stops when the phone is locked or put in a pocket.
- A user's API key leaks to our server, to logs, or to anyone else.
- The fetch service becomes an open proxy that strangers can abuse (or that can reach internal
  network addresses).
- Silently presenting a partial paper (e.g. abstract only) as if it were the full text.
- Losing the user's place.

## 5. Constraints

- **Browsers can't fetch arbitrary publisher pages** (CORS), so a server-side fetch is required.
- **Many publishers (incl. Cell/Elsevier) paywall or bot-block automated fetches.** Some links will
  produce abstract-only or nothing at all; the UI must say so clearly.
- **Browser speech (Web Speech API) usually stops when the screen locks**, and is unreliable on iOS.
  Background/lock-screen playback needs real audio, i.e. a cloud TTS that returns audio files.
- **Anthropic/Claude does not offer text-to-speech.** The voice provider is OpenAI.
- A Claude subscription does not include API access; this is irrelevant here since Claude isn't used.
- The OpenAI API accepts browser requests (CORS), so TTS calls can go **directly from the user's
  browser to OpenAI**, and the key never touches our server.
- Browser storage is per-device and per-browser; `localStorage` is ~5 MB, so large content needs
  IndexedDB (see 8.6).

## 6. Approaches considered

| | Approach | Trade-offs |
|---|---|---|
| **A (chosen)** | **Vite + React SPA, plus one tiny serverless fetch function.** Parsing (HTML and PDF), library, progress, and playback all run in the browser. The server only fetches a URL and passes the bytes back. Hosted on Vercel (free tier). Installable PWA. | Smallest, cheapest, hardest-to-abuse server. Fits "everything per device". Parsing large PDFs on the phone takes a few seconds. |
| B | Next.js full-stack, server-side parsing. | More to host and maintain, server cost grows with users, and gains little because state, keys and playback are on the device anyway. |
| C | Browser-only with a public CORS proxy. | Unreliable, rate-limited, third party sees every request. Rejected. |

The user picked **A**.

## 7. Decided by the user

- React web app, mobile-friendly, green primary with orange accent.
- Paper input is by URL, from any source.
- Read-back for the whole article and per paragraph.
- Store processed papers and the exact resume position on the device; the user can delete them.
- Figures and tables can be expanded and zoomed.
- Architecture A (SPA + tiny fetch function).
- Voice: free browser voice by default. Users may optionally add **their own OpenAI API key** to get
  OpenAI voices with lock-screen playback. The key is entered in Settings and stored in that browser.
- There may be other users, so each user brings their own key and nobody spends anyone else's quota.
- PDF links are supported as well as HTML pages.
- **Users can also upload a PDF** they downloaded themselves. This is the backup for paywalled or
  bot-blocked links (e.g. Cell, or papers the user reaches through institutional access). See 8.5a.
- **Sharing: a link given to known people, for now** (not public). The fetch service is protected by
  an access code. See 8.4.
- **Main device: Android (Chrome). It must also work on iPhone (Safari).** See 8.13.

## 8. Design

### 8.1 Tech stack

- **Vite + React 18 + TypeScript** (strict mode).
- **React Router** for routes.
- **Zustand** for app state (library index, player state, settings), with small, focused stores.
- **IndexedDB** via `idb-keyval` (or `idb`) for paper content and PDF figure snapshots;
  `localStorage` for small things (settings, progress index). See 8.6.
- **pdfjs-dist** (pdf.js) for PDFs, run in a Web Worker.
- **@mozilla/readability** as the generic HTML extraction fallback.
- **react-zoom-pan-pinch** for the figure/table viewer.
- **vite-plugin-pwa** for installability and offline access to saved papers.
- Styling: **CSS Modules + CSS custom properties** (design tokens), with no heavy UI framework.
- Quality: ESLint, Prettier, **Vitest + React Testing Library**; parser tests use saved fixture
  pages/PDFs. Optional Playwright smoke test for the main flow.
- Serverless function: Vercel Node function at `/api/fetch`.

### 8.2 Project structure (feature-based)

```
api/
  fetch.ts                # serverless fetch proxy
src/
  app/                    # App shell, router, providers, layout, global styles/tokens
  features/
    library/              # Home: add-URL form, paper list, delete/clear, storage usage
    import/               # Import pipeline: fetch → detect type → parse → save; progress UI
    reader/               # Reader page: section nav, paragraph blocks, figures, tables
    player/               # Player bar, playback queue, Media Session, wake lock
    viewer/               # Full-screen zoomable figure/table viewer
    settings/             # Voice engine, OpenAI key, voice, speed, reading preferences
  lib/
    parsing/
      html/               # site-specific extractors + generic Readability fallback
      pdf/                # pdf.js worker, layout heuristics, figure snapshotting
      model.ts            # Paper/Section/Block types
      speechText.ts       # turns block text into speakable text
    speech/
      SpeechEngine.ts     # common interface
      browserEngine.ts    # Web Speech API implementation
      openaiEngine.ts     # OpenAI TTS implementation
    storage/              # IndexedDB + localStorage wrappers, migrations
    net/                  # client for /api/fetch
  components/ui/          # Button, IconButton, Sheet, Dialog, Toast, Spinner, etc.
```

Feature folders own their components, hooks and store slices. `lib/` holds framework-free logic,
which is easier to unit-test.

### 8.3 Document model

```ts
type Paper = {
  id: string;              // hash of normalized URL, or SHA-256 of file bytes for uploads
  origin: 'url' | 'upload';
  url?: string;            // absent for uploads (unless the PDF's metadata contains a DOI/URL)
  fileName?: string;       // for uploads
  sourceType: 'html' | 'pdf';
  title: string;
  authors: string[];
  journal?: string;
  published?: string;
  doi?: string;
  completeness: 'full' | 'abstract-only' | 'partial';
  sections: Section[];
  importedAt: string;
  lastOpenedAt: string;
};

type Section = { id: string; heading: string; level: 1 | 2 | 3; blocks: Block[]; children?: Section[] };

type Block =
  | { kind: 'paragraph'; id: string; text: string; html?: string }
  | { kind: 'figure';    id: string; label?: string; caption: string; image: ImageRef }
  | { kind: 'table';     id: string; label?: string; caption: string; html?: string; image?: ImageRef };

type ImageRef = { type: 'remote'; url: string } | { type: 'blob'; key: string }; // blob = IndexedDB
```

Every paragraph has a stable `id` (section index + paragraph index), which progress and the player use.

### 8.4 Fetch service (`/api/fetch?url=…`)

- **Access code required.** Valid codes are set by the owner as a Vercel environment variable
  (`ACCESS_CODES`, comma-separated, so a code can be revoked by removing it). On first use, the app asks
  for the code and stores it in `localStorage`. It sends the code as a request header on every call. Requests
  without a valid code get `401`, and the app shows the "Enter access code" screen again. Reading saved
  papers and uploading PDFs work without a code (they don't use the server).
  The design allows moving to public use later (shared rate-limit store, signed tokens) without
  changing the client much. That is out of scope now.
- Accepts only `http`/`https` URLs. It resolves DNS and **refuses private, loopback, link-local
  and metadata addresses**, and re-checks after every redirect (max 5 redirects).
- Allowed response types: HTML, PDF, and images (images so figures that block hotlinking can still
  be shown). Anything else is rejected.
- Limits: 15 s timeout, 30 MB maximum body, best-effort per-code rate limit (e.g. 30 requests/min,
  in memory per instance. That's acceptable because access is already gated by the code).
- Sends an honest user agent (e.g. `Paperback/1.0`). It does not impersonate browsers and does not
  try to get around bot protection.
- Returns the bytes, the final URL (after redirects) and the content type. It stores nothing and
  logs no URLs beyond what the platform logs by default.

### 8.5 Import pipeline

1. Normalize URL, compute `id`. If the paper is already in the library, open it (offer "re-import").
2. Fetch through `/api/fetch`. Detect PDF vs HTML from content type and magic bytes.
3. **HTML:**
   - Try **site-specific extractors** first, for common platforms: Cell/Elsevier (ScienceDirect),
     Nature/Springer, PubMed Central / Europe PMC, arXiv (HTML version), bioRxiv/medRxiv, PLOS,
     Wiley, MDPI, Frontiers. Each one maps that site's markup to the document model.
   - **Generic fallback:** Readability for the main content, then split into sections on `h1`–`h4`.
     Figures come from `<figure>`/`<img>` + `<figcaption>`, and tables come from `<table>` with
     nearby caption.
   - Read metadata from `citation_*` meta tags (title, authors, journal, DOI, `citation_pdf_url`).
   - **Completeness check:** if the body is only an abstract (or very short) and `citation_pdf_url`
     exists, try the PDF automatically. If the result is still short, mark it `abstract-only` and show
     a clear banner.
4. **PDF (in a Web Worker):**
   - Extract text items with positions and font info via pdf.js.
   - Detect and drop repeated headers/footers and page numbers. Handle two-column layouts by
     x-position clustering. Fix hyphenation at line ends.
   - Headings: font size/weight above the body baseline, or numbered patterns
     ("1 Introduction", "2.1 Methods"), or known section names (Abstract, Introduction, Results,
     Discussion, Methods, References…).
   - Paragraphs: vertical gaps larger than the line spacing, or indentation changes.
   - Figures/tables: find "Figure N" / "Fig. N" / "Table N" captions. Render the page to a canvas,
     **crop the region above the caption** (for figures) or around it (for tables). If cropping is
     uncertain, use the whole page. Store as JPEG blob in IndexedDB.
     Tables from PDFs are images, not real tables.
5. Save the paper to IndexedDB and add it to the library index. Navigate to the reader.

Progress is shown during import (fetching → parsing → saving). Errors are explained in plain words,
e.g. "This site blocked automated access", "Only the abstract is publicly available",
"This doesn't look like a paper". **Every blocked/abstract-only result offers "Upload the PDF
instead"**, with a hint to open the link in the browser, download the PDF there (where the user's own
login/subscription works), then upload it.

### 8.5a Uploading a PDF

The import pipeline takes either a URL or local file bytes. After step 2 (fetch), both paths run the
same parsing and saving code.

- **File picker** on the Library screen ("Upload PDF"), plus drag-and-drop on desktop.
- **Android: "Share → Paperback".** When installed as a PWA, the web app manifest declares a
  `share_target` that accepts PDF files (and URLs/text, so sharing a link from Chrome also works).
  The service worker receives the shared file and passes it to the import pipeline.
- **iPhone:** iOS doesn't support web share targets, so iPhone users upload through the file picker
  ("Choose from Files"). The UI shows this hint on iOS.
- Uploads need no server and no access code. The paper `id` is a hash of the file contents, so
  uploading the same file twice opens the existing entry.
- If the PDF metadata contains a DOI, it's shown with a link to the paper.

### 8.6 Storage

The user asked for "local storage". This is implemented as **on-device browser storage**:
- `localStorage`: settings (except the key, see 8.8), the library index (id, title, source, progress %,
  last opened), and progress per paper (`{ paperId, blockId, updatedAt }`).
- IndexedDB: full paper content and PDF figure images, which are too big for `localStorage`.
- Progress is saved whenever the current paragraph changes, and when the page is hidden.
- Library screen: delete one paper (with confirm, removes content, images and progress), "Clear all",
  and approximate storage used (`navigator.storage.estimate`).
- A version number on stored data supports future migrations.

### 8.7 Reader

- Top: title, authors, journal/date, link to original, completeness banner if not full.
- Section navigation: a "Contents" sheet listing sections; tap to jump.
- Each paragraph shows a small **play button** (plays this paragraph only). The paragraph being read
  is highlighted, and the view auto-scrolls to follow it unless the user has scrolled away
  (then a "Back to current" chip appears).
- Figures/tables appear inline with captions. Tapping opens the viewer (8.9).
- **Play all** button (also in the player bar) starts continuous reading from the current position
  (resume point, or the top).
- On open, if progress exists: a "Continue from Results ¶3" prompt.

### 8.8 Speech

Common `SpeechEngine` interface: `play(blocks, startIndex, mode)`, `pause`, `resume`, `stop`,
`next`, `previous`, and events (`blockstart`, `blockend`, `error`, `end`). The player feature owns a
queue of paragraph blocks and is engine-independent.

**Speakable text** (`speechText.ts`), my calls with reasons:
- Strip inline citation markers like `[12]`, `[3–5]`, superscript reference numbers, and
  "(Smith et al., 2020)" style citations, which are noise when heard.
- Read section headings before the first paragraph of a section ("Results.").
- Read figure/table captions in continuous mode only if the setting "Read captions" is on (default off).
- Skip References, Acknowledgments, Author contributions, Declaration of interests and
  Supplementary sections in continuous mode (they still display, and per-paragraph play works).
- Expand a few common abbreviations that TTS mangles (e.g. "Fig." → "Figure", "et al." → "and colleagues")
  using a small table.

**Browser engine (default, free):** `speechSynthesis`, splitting paragraphs into sentences (Chrome
cuts off long utterances). It requests a Screen Wake Lock while playing so the screen stays on,
and the UI tells the user that locking the screen may stop playback with this voice.

**OpenAI engine (optional, user's own key):**
- Calls `POST https://api.openai.com/v1/audio/speech` **directly from the browser** (model
  `gpt-4o-mini-tts`, voice selectable, mp3). Paragraphs longer than the API input limit are split at
  sentence boundaries.
- Plays through one persistent `<audio>` element, so iOS/Android continue playing with the screen
  locked. While a paragraph plays, the next one is generated in advance, so there are no gaps.
- **Media Session API**: lock-screen/headphone controls (play/pause, previous/next paragraph) and
  metadata (paper title, current section).
- Generated audio is kept in memory for the session only (not persisted), my call to keep storage
  small. Audio is only generated for what's about to be played.
- Errors (bad key, quota exceeded, network) pause playback and show a clear message. There's an
  offer to switch to the browser voice.

**Key handling:**
- Settings has a password-type field for the OpenAI key, a "Test voice" button, and "Forget key".
- Stored in `localStorage` on that device only. It is never sent to our server and never logged.
- Settings shows plain-language advice: create a dedicated key just for Paperback, and set a
  monthly budget limit in the OpenAI dashboard. There is also a rough cost estimate per paper.
- A strict Content Security Policy (no third-party scripts, `connect-src` limited to self and
  `api.openai.com`, plus the image proxy) reduces the chance of a script reading the key.

**Controls:** speed (0.75×–2×, both engines), voice choice, engine choice.

### 8.9 Figure & table viewer

- Full-screen overlay with pinch-zoom, double-tap zoom, pan, +/− and reset buttons, and swipe down /
  close button to dismiss. Caption shown below (collapsible).
- HTML tables are rendered as real tables (horizontally scrollable inline). In the viewer they can be
  zoomed and panned. PDF tables are images.
- Previous/next to move between figures of the same paper.
- Remote images go through `/api/fetch` if direct loading fails (hotlink protection).

### 8.10 Screens & layout

- `/`: **Library**. Add-URL field at the top (paste button on mobile), list of papers with title,
  source, progress bar and last-opened time; swipe or menu to delete; "Clear all" in a menu.
- `/read/:paperId`: **Reader**, with a fixed **player bar** at the bottom: play/pause (orange), previous/next
  paragraph, speed, and current position ("Results · ¶ 4 of 12").
- `/settings`: **Settings**: voice engine, OpenAI key, voice, speed, read captions, theme.

```
┌─────────────────────────┐
│ ☰ Paperback        ⚙    │   green header
├─────────────────────────┤
│ 2 Results            ▶  │   section heading, play-section
│ ▶ Lorem ipsum dolor...  │   paragraph with play button
│ ┃ (highlighted, now     │   current paragraph, orange edge
│ ┃  reading)             │
│ [ Figure 2 thumbnail ]  │   tap → full-screen zoom
├─────────────────────────┤
│ ⏮   ⏯(orange)   ⏭  1.25×│   player bar
│ Results · ¶ 4 of 12     │
└─────────────────────────┘
```

**Visual design:**
- Primary green around `#2E7D5B` (header, links, progress), deep green for text accents.
- Orange around `#F28C28` for the main action (Play), the current-paragraph highlight and focus rings.
- Neutral, warm off-white background. Comfortable reading typography (serif or high-legibility sans
  for body, ~18px on mobile, 1.6 line height).
- Light and dark themes (follow the system, with a setting to override). Colour contrast meets
  WCAG AA.
- Touch targets ≥ 44px, safe-area insets respected, no horizontal scrolling except inside tables.

### 8.11 Accessibility

Semantic landmarks and headings, all controls keyboard-reachable and labelled, visible focus
states, `aria-live` announcements for player state, `prefers-reduced-motion` respected.

### 8.12 PWA

Installable, with app icons in the brand colours. The app shell and saved papers work offline.
Importing new papers and OpenAI voices need a connection. The browser voice can work offline.

### 8.13 Devices and background playback

Main device is **Android Chrome**. **iPhone Safari must also work.**

- **Build order:** before building the reader UI, make a small playback spike (OpenAI engine:
  one `<audio>` element, pre-generated next paragraph, Media Session controls). Prove it keeps going
  through several paragraphs with the screen locked on Android Chrome (tab and installed PWA). Then
  repeat the test on iPhone Safari (tab and home-screen app).
- **iOS-specific care:** start playback only from a user tap. Reuse the same `<audio>` element and
  swap its source in the `ended` handler, rather than creating new elements. Keep the next
  paragraph's audio ready before the current one ends. Re-register Media Session handlers after
  each swap. If the home-screen app turns out less reliable than Safari tabs on iOS, the app
  recommends the better option on iPhone.
- **Fallback if gapless swapping proves unreliable on iOS:** join the upcoming few paragraphs into one
  longer audio file and seek within it to highlight paragraphs.
- **Browser voice:** on both platforms it may stop when the screen locks. The app says so and keeps
  the screen awake (Wake Lock) while playing.
- **Test devices:** a recent Android phone with Chrome (primary) and an iPhone with current Safari.
  Desktop Chrome/Firefox/Safari as secondary.

## 9. My calls (not decided by the user, open to change)

- Zustand for state, CSS Modules for styling, `react-zoom-pan-pinch` for zoom, Vercel for hosting.
- IndexedDB for paper content (alongside `localStorage`) because of size limits.
- Citation markers stripped and back-matter sections skipped in continuous reading. Captions
  not read by default.
- OpenAI model `gpt-4o-mini-tts`. Audio cached in memory only.
- When a page only yields the abstract, automatically try the PDF linked in its metadata.
- Strict CSP and per-code rate limiting on the fetch service. Access codes are stored as an environment
  variable rather than in a database.
- PWA support, including the Android share target.
- Playback spike first, before the reader UI.

## 10. Left to the builder

- Exact heuristics and thresholds for PDF heading/paragraph/figure detection, tuned on fixtures.
- Which site-specific extractors to ship first (start with the platforms listed in 8.5, prioritise
  by how common they are).
- Exact colour values beyond the primary/accent guidance, icon set, fonts.
- Rate-limit numbers and size limits for the fetch service.
- Test fixture collection (a handful of real papers per supported platform, plus several PDFs).
