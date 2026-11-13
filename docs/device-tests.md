# Device tests: lock-screen playback (OpenAI engine)

Gate before Task 15 (the reader UI). See spec 8.13.

## How to run

1. `npm run dev -- --host`, then open `http://<your-PC-LAN-IP>:5173/dev/spike` on the phone (same Wi-Fi), or deploy a preview built with `VITE_ENABLE_SPIKE=1`.
2. Paste an OpenAI key (it is not saved), pick a voice, and tap **Play 5 paragraphs**.
3. Lock the screen straight away, and keep the phone locked until all 5 paragraphs have played (about 3 minutes).
4. Unlock and check the on-page log: it should show `itemstart 1` to `itemstart 5`, then `end`.

If iOS stops between paragraphs, apply the spec 8.13 fallback: in `openaiEngine`, join the next N items (4000 chars total at most) into one request, and fire `itemstart` from `timeupdate` using each item's share of the characters. Then re-test.

## Results

Fill in Result with Pass / Fail / Partial, and add notes (device model, OS and browser version, where it stopped).

| # | Device / mode | Check | Result | Notes |
|---|---|---|---|---|
| 1 | Android Chrome tab | Start, lock the screen: all 5 paragraphs play through | | |
| 2 | Android Chrome tab | Lock-screen **next** skips to the next paragraph | | |
| 3 | Android Chrome tab | Lock-screen **previous** goes back a paragraph | | |
| 4 | Android Chrome tab | Lock-screen play/pause works | | |
| 5 | Android installed PWA (after Task 18) | Start, lock the screen: all 5 paragraphs play through | | |
| 6 | Android installed PWA (after Task 18) | Lock-screen next / previous work | | |
| 7 | iPhone Safari tab | Start, lock the screen: all 5 paragraphs play through | | |
| 8 | iPhone Safari tab | Lock-screen next / previous work | | |
| 9 | iPhone home-screen app | Start, lock the screen: all 5 paragraphs play through | | |
| 10 | iPhone home-screen app | Lock-screen next / previous work | | |
| 11 | Phone, Library page | Library at 360px: no horizontal scroll, 44px targets | | |
| 12 | Phone, Library page | Import HTML link | | |
| 13 | Phone, Library page | Upload PDF → figure snapshots appear | | |
| 14 | Android Chrome | Install as app (Android) | | |
| 15 | Android installed PWA | Share → Paperback with a PDF (Android) | | |
| 16 | Android installed PWA | Share a link → Paperback (Android) | | |
| 17 | Phone, installed PWA | Saved paper opens offline | | |
| 18 | Phone / desktop, preview build | No CSP errors in console during import/read/play | | |

## Outcome

- iOS fallback (joined requests) needed: _pending_
- Better option to recommend on iPhone (Safari tab or home-screen app): _pending_
