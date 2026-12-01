# Paperback

Paperback is a mobile-first web app that reads scientific papers aloud. Paste a link to a paper or upload a PDF, and Paperback turns it into a clean, readable text you can listen to, paragraph by paragraph, with figures and tables kept alongside. It installs on your phone like an app and keeps your papers on the device.

- Import from a web link (arXiv, PMC, Wiley, MDPI and many other publishers) or upload a PDF.
- Listen with the free voices built into your phone or browser.
- Play the whole paper, or one paragraph at a time.
- Pinch-zoom figures and tables.
- Lock-screen controls (play, pause, next, previous) while it reads.
- Works offline for papers you have already saved.

## Requirements

- Node 20 or newer (LTS).
- A Vercel account to deploy it (the free plan is enough).

## Local development

```bash
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

`npm run dev` serves only the front end. Importing from a link goes through the `/api/fetch` serverless function, which needs Vercel's runtime. To run it locally:

1. Create a file called `.env.local` in the project root containing:
   ```
   ACCESS_CODES=dev
   ```
2. Run `npx vercel dev` (the first run asks you to log in and link the project).
3. In the app, enter `dev` when it asks for an access code.

PDF uploads do not need the server or an access code.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server. |
| `npm run build` | Typecheck everything, then build for production into `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm test` | Run all tests once (Vitest). |
| `npm run test:watch` | Run tests in watch mode. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Typecheck the app, the service worker and the API. |
| `npm run fixtures:pdf` | Regenerate the PDF test fixtures. |
| `npm run icons` | Regenerate the app icons in `public/icons/`. |

## Deploying to Vercel

1. Push the repository to GitHub.
2. In Vercel, choose **Add New... > Project** and import the repository.
3. Set the **Framework Preset** to **Vite**. The defaults (build command `npm run build`, output directory `dist`) are correct. `vercel.json` already contains the API settings, the single-page-app rewrite and the security headers.
4. Under **Environment Variables**, add `ACCESS_CODES` (see below).
5. Click **Deploy**. Open the URL Vercel gives you and try importing a paper.

To get a preview URL from the command line instead, run `npx vercel deploy` from the project root.

### Adding and revoking access codes

Access codes protect the link-fetching function, so that only people you trust can use your server to download papers. They are set in the `ACCESS_CODES` environment variable as a comma-separated list, for example:

```
ACCESS_CODES=alice-7f3k,bob-92xq,carol-p4zt
```

- **Add a code:** add it to the list.
- **Revoke a code:** remove it from the list.
- Environment variable changes only apply to new deployments. After editing, redeploy (Vercel dashboard: **Deployments**, then **Redeploy** on the latest one).

Use a different, hard-to-guess code for each person so you can revoke one without affecting the others. Uploading a PDF never needs a code.

## Using Paperback

- **Add a paper:** on the Library page, paste a link and tap Import, or upload a PDF. If a link cannot be read fully (for example a paywall), Paperback tells you and suggests uploading the PDF instead.
- **Listen:** open a paper and tap play to read the whole paper, or tap a single paragraph to play just that one. Next and previous move between paragraphs, also from the lock screen.
- **Figures and tables:** tap a figure or table to open the viewer, then pinch to zoom and drag to pan.
- **Settings:** choose the voice, reading options and the theme.
- **Remove papers:** remove one paper from the Library, or clear everything from Settings.

### Install on Android

Open the site in Chrome, open the menu and choose **Add to Home screen** (or **Install app**). Once installed, Paperback also appears in Android's share sheet: in another app, share a PDF or a link and choose **Paperback** to import it directly.

### Install on iPhone

Open the site in Safari, tap **Share**, then **Add to Home Screen**. iOS does not support sharing into web apps, so to import a PDF, save it in the Files app and use the upload button in Paperback to pick it from Files.

## Known limits

- **Paywalls and bot protection.** Some publishers (Cell Press and Elsevier, among others) block automated downloads or only show the abstract. Download the PDF yourself and upload it instead.
- **iPhone has no share target.** Upload through Files, as described above.
- **Screen lock.** The built-in voice may stop when the screen locks, depending on the phone and browser, so Paperback asks the screen to stay on while it reads. See `docs/device-tests.md` for the device checks.
- **Wiley and MDPI.** Support for these publishers was built from hand-made test pages rather than real articles, so it may need tuning when it meets real pages.

## Privacy

Your papers, reading position and settings are stored in your browser on your device. The server only fetches a web page when you import a link, and it stores nothing: no papers, no logs of what you read. Speech is generated on your device by your browser.

## Project structure

```
api/
  fetch.ts            Serverless function that fetches a paper by URL (access code required)
  _lib/               Fetch handler, URL safety checks and rate limiting
src/
  app/                App shell, routes and theme
  components/         Shared UI components
  features/
    access/           Access code dialog
    import/           Importing from a link or a PDF, and share-target handling
    library/          Library page
    reader/           Reader page
    player/           Playback controls
    viewer/           Zoomable figure and table viewer
    settings/         Settings page
  lib/
    parsing/          HTML and PDF parsing into the paper model
    speech/           Browser voice engine, media session, wake lock
    storage/          IndexedDB and localStorage persistence
    net/              Client for /api/fetch
  sw.ts               Service worker (offline support and the share target)
scripts/              Icon and PDF fixture generators
docs/device-tests.md  Manual checks to run on real phones
```
