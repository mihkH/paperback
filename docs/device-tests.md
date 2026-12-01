# Device tests

Manual checks to run on real devices. Rows 1 to 10 record how the built-in browser voice behaves with the screen locked.

## How to run these

1. Get the app onto the device, either way:
   - Same Wi-Fi: run `npm run dev -- --host` on the PC, then open `http://<your-PC-LAN-IP>:5173` on the phone. (Service worker, install and share-target checks need a real HTTPS deployment, so use a Vercel preview for those.)
   - Vercel preview: deploy with `npx vercel deploy`, with `ACCESS_CODES` set in the project's environment variables.
2. For rows 1 to 10, open a saved paper, tap play, lock the screen straight away and keep it locked for about 3 minutes. Unlock and note how far playback got.
3. For all rows, use the real app. Fill in **Result** with Pass / Fail / Partial, and put the device model, OS and browser version, and where it stopped in **Notes**.

## Checks

| # | Device / context | Check | Expected | Result | Notes |
|---|---|---|---|---|---|
| 1 | Android Chrome tab | Play a paper, lock the screen | Note whether playback continues | | |
| 2 | Android Chrome tab | Lock-screen **next** | Skips to the next paragraph | | |
| 3 | Android Chrome tab | Lock-screen **previous** | Goes back a paragraph | | |
| 4 | Android Chrome tab | Lock-screen play/pause | Pauses and resumes | | |
| 5 | Android installed PWA | Play a paper, lock the screen | Note whether playback continues | | |
| 6 | Android installed PWA | Lock-screen next / previous | Both work | | |
| 7 | iPhone Safari tab | Play a paper, lock the screen | Note whether playback continues | | |
| 8 | iPhone Safari tab | Lock-screen next / previous | Both work | | |
| 9 | iPhone home-screen app | Play a paper, lock the screen | Note whether playback continues | | |
| 10 | iPhone home-screen app | Lock-screen next / previous | Both work | | |
| 11 | Phone, Library page | Library at 360px wide | No horizontal scroll, 44px touch targets | | |
| 12 | Phone, Library page | Import an HTML link | Paper appears in the Library | | |
| 13 | Phone, Library page | Upload a PDF | Paper imports and figure snapshots appear | | |
| 14 | Android Chrome | Install as app | Installs and opens standalone | | |
| 15 | Android installed PWA | Share a PDF to Paperback | PDF is imported | | |
| 16 | Android installed PWA | Share a link to Paperback | Link is imported | | |
| 17 | Phone, installed PWA | Open a saved paper offline | Paper opens with no network | | |
| 18 | Phone / desktop, preview build | Import, read and play with the console open | No CSP errors | | |
| 19 | Android Chrome tab | Import an arXiv link | Paper imports in full | | |
| 20 | Android Chrome tab | Import a PMC link | Paper imports in full | | |
| 21 | Android Chrome tab | Import the Cell example link | "Blocked" or abstract-only, and the upload offer is shown | | |
| 22 | Android installed PWA | Upload a PDF through Share, then Paperback | PDF is imported | | |
| 23 | Android installed PWA | Browser voice through 10+ paragraphs, screen on | Plays through, lock-screen controls work | | |
| 24 | Android installed PWA | Close the app and reopen | Resumes where you left off | | |
| 25 | Android installed PWA | Pinch-zoom a figure | Zooms and pans smoothly | | |
| 26 | Android installed PWA | Remove one paper, then clear all | Both work, Library ends up empty | | |
| 27 | iPhone Safari tab | Import an arXiv link, a PMC link and the Cell example link | arXiv and PMC import; Cell gives "blocked" or abstract-only and the upload offer | | |
| 28 | iPhone Safari tab | Upload a PDF through Files | PDF is imported | | |
| 29 | iPhone Safari tab | Browser voice through 10+ paragraphs, screen on | Plays through, lock-screen controls work | | |
| 30 | iPhone Safari tab | Close the tab and reopen | Resumes where you left off | | |
| 31 | iPhone home-screen app | Browser voice through 10+ paragraphs, screen on | Plays through, lock-screen controls work | | |
| 32 | iPhone home-screen app | Import links (arXiv, PMC, Cell example), upload a PDF through Files | Same results as rows 27 and 28 | | |
| 33 | iPhone home-screen app | Close the app and reopen | Resumes where you left off | | |
| 34 | iPhone Safari tab and home-screen app | Pinch-zoom a figure | Zooms and pans smoothly | | |
| 35 | iPhone Safari tab and home-screen app | Remove one paper, then clear all | Both work, Library ends up empty | | |
| 36 | Desktop Chrome | Import a link and upload a PDF | Both import | | |
| 37 | Desktop Chrome | Play a paper | Plays paragraph by paragraph, highlights follow | | |
| 38 | Desktop Chrome | Open the figure / table viewer | Opens, zooms and closes | | |
| 39 | Vercel preview, any browser | Import a >5 MB PDF link | Streams through `/api/fetch` (over Vercel's ~4.5 MB buffered limit) and imports | | |

## Outcome

- Browser voice keeps playing with the screen locked: _pending_
- Better option to recommend on iPhone (Safari tab or home-screen app): _pending_
