# eFScore: Sofascore-style analytics for eFootball

Track your eFootball matches the way Sofascore tracks real football: score, timeline, team stats, lineups on a pitch, per-player stats, and a real-life style **rating (3.0–10.0) for every player**.

## How data gets in

eFootball has no public API, so no third-party app can log in to your Konami account. eFScore reads **what your screen shows**:

| Platform | How |
|---|---|
| Phone (main) | Record your screen with the phone's built-in recorder while you play, open the post-match **Stats**, **Player ratings** and **summary** screens, stop, then **Capture → Choose screen recording**. eFScore scans the video in the browser: still stats screens are kept for the AI reader, and the **radar** (mini-map) is read frame by frame for team movement. Nothing is uploaded. |
| PC (Steam) | **Capture → Start screen share**. Pick the eFootball window. With *Auto-grab stats screens* on, eFScore keeps a frame each time a new page settles on screen (local motion detection, no API cost). You can also press *Grab frame now*. |
| Screenshots | Take screenshots of the same screens and upload them on **Capture**. |
| Squad / account | **Capture → My squad / account**. Screenshot your Game Plan or player list to import your players. |
| Anything | **Manual entry** to type a match by hand. |

The screenshots are read by one of three readers, picked in **Settings → Screen reading**. You check and edit the result, then save.

| Reader | Cost | Key | Where screenshots go |
|---|---|---|---|
| On this phone (default) | Free | None | Nowhere. Tesseract.js OCR runs in the browser (`src/lib/ocr.ts`), parsers in `src/lib/ocrParse.ts` |
| Gemini | Free tier | Your own, from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Google (`gemini-flash-latest`, JSON schema output) |
| Claude | Paid | Your own, from console.anthropic.com | Anthropic (`claude-opus-5-5`, structured output) |

The on-device reader reads the post-match **Stats** and **Player ratings** screens best. It cannot read per-player passes or shots that eFootball doesn't show. Use only keys you created yourself.

What eFootball shows per player (rating, goals, assists) is used as-is. Per-player passes, shots, tackles and the rest aren't shown by the game, so they are **estimated from team totals by position** and marked *est.* in grey italics.

## Movement, heatmaps and momentum

The eFootball radar draws every player as a coloured dot. On the first recording you set it up once (remembered after that):
1. Scrub to a moment of gameplay and tap the radar to place the yellow box over it.
2. Tap **My team colour** then one of your dots, and the same for the opponent. The setup shows how many dots it finds live (aim for about 11 each).
3. Say which way you attack in the first half. Ends switch at half time by default.

From that eFScore builds, per match: a Sofascore-style **attack momentum** chart, **heatmaps** for both teams, and a **territory** split (own / middle / final third). The home page sums every recorded match into a season heatmap. Dots have no names, so movement is per team, not per player. Frames where the radar is hidden (replays, menus) are skipped.

## Charts

- Match → **Analysis**: momentum, heatmap per team, territory, team profile radar (possession, shot share, shot and pass accuracy, ball winning, discipline), ratings bar chart.
- Home: season trends (goals scored/conceded, possession and pass accuracy, team rating), win/draw/loss split, season heatmap.
- Player: per-90 profile radar (season vs last match), goals and assists per match, rating form.
- Squad: strength by line (avg OVR), depth warnings, players in form.

## Android app: automatic capture

The Android app (`android/`, Capacitor) adds what a web page cannot do: it watches the screen while you play.

1. Download `eFScore.apk` from the [latest release](https://github.com/yusufhasanaditta/efootball-analyze/releases/latest) on your phone and install it (allow installs from your browser).
2. Tap **Start capture** on the dashboard and allow screen capture.
3. Switch to eFootball and play. At full time open **Stats** and **Player ratings**. A foreground service samples the screen once a second and keeps a JPEG each time the picture settles after motion (`CaptureService.java`). Gameplay never holds still, so it keeps menus and stats pages.
4. Open the dashboard. Kept frames are grouped by time (one group per match), read with the reader chosen in Settings (free on-device OCR by default) and saved as matches with source `auto`. Frames are deleted after they are read.

Frames stay in the app's private storage until they are read. If the game blocks capture (`FLAG_SECURE`), frames are black; the app says so and the screen-recording upload on Capture still works.

The APK is built by `.github/workflows/android.yml` on every push to `main` (debug build). To build locally: `npm run build && npx cap sync android`, then open `android/` in Android Studio.

### iPhone (planned)

iOS only lets an app see other apps through a ReplayKit **Broadcast Upload Extension**. The plan: an iOS target in Capacitor with a broadcast extension that runs the same still-after-motion check and writes kept frames to a shared App Group container, which the app reads on open. It needs a Mac with Xcode and an Apple Developer account. Until then, use the iPhone screen recorder and upload the video on Capture.

## Install on your phone

eFScore is a PWA. Open the site in Chrome (Android) and choose **Add to Home screen / Install app**, or in Safari (iPhone) **Share → Add to Home Screen**. It runs full screen and the app shell works offline.

## Rating model

Every player starts at 6.0:
- Goals, assists, key passes, shots on target, tackles, interceptions, saves, and pass accuracy above 80% add to the score. Weights depend on position (GK / DEF / MID / ATT).
- Goals conceded, cards, defeats and missed shots take points away.
- Short cameos are pulled toward 6.5.
- The in-game rating, when known, is blended in at 40%.
- Final score is clamped to 3.0–10.0.

See [`src/lib/rating.ts`](src/lib/rating.ts).

## Cloud sync (optional)

Without setup, everything stays in your browser (localStorage). To sync matches, cards, managers and your squad across devices:

1. Create a free project at [supabase.com](https://supabase.com).
2. In its SQL editor, run [`supabase/schema.sql`](supabase/schema.sql). It creates `efs_items` (per-user data, row-level security) and `community_cards` (shared player cards).
3. In **Authentication → URL configuration**, add your site address (for example `https://<user>.github.io/efootball-analyze/`) as the Site URL and as a redirect URL.
4. Give the app the project URL and the **anon** key, either:
   - as GitHub repository **variables** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the deploy workflow passes them to the build), or
   - in **Settings → Supabase connection** on each device.
5. Sign in with the email link in **Settings**. Sync runs on sign-in, a few seconds after each change, and when the tab regains focus. Conflicts resolve per item: the newest edit wins, and deletions sync too.

Signed-in users can share their own cards to the community database from **Database**.

## Privacy

- The anon key is public by design. Row-level security limits each account to its own rows.
- The default reader runs on the device: screenshots are not uploaded.
- Gemini and Anthropic keys stay in your browser. They are never synced or exported and are sent only to Google or `api.anthropic.com`. Use your own device and set a spend limit on a paid key.

## Develop

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # rating, sync-merge, auto-grab and radar tests
npm run build
```

Stack: Vite, React 19, TypeScript, React Router (hash routes for GitHub Pages), `@anthropic-ai/sdk`, zod, `@supabase/supabase-js` (lazy-loaded).
Deploys to GitHub Pages on every push to `main` (`.github/workflows/deploy.yml`).

## Dream Team and player database

**My Squad** follows eFootball's Dream Team: pick a formation, team playstyle (Possession Game, Quick Counter, Long Ball Counter, Out Wide, Long Ball, Overload) and manager. The best XI is placed on a pitch, marked by whether each player's playstyle suits the team playstyle, and the suggestions panel points out weak manager proficiency, players out of position, better-fitting bench players and cards that can still level up. Reading the Game Plan and manager screens fills in formation, proficiency, playstyles and levels.

About 330 starter cards from ~35 clubs and 31 managers ship with the app (`src/data/players.ts`, `src/data/seed.ts`). Overall values are approximate. Add your own cards, or load cards other users shared when cloud sync is on.

**efHub.** Every card and manager links to [efHub](https://efhub.com) for full stats, skills and progression: either the exact card you pasted (only `https://efhub.com/players/<id>` and `/managers/<id>` are accepted) or an efHub search by name. eFScore does not copy efHub data; efHub's content is theirs.

## Roadmap

- Head-to-head view per opponent
- Auto-detect radar position and team colours
- Stats-screen classifier to skip menus and pause screens during auto-grab

*Fan-made tool. Not affiliated with KONAMI or eFootball™.*
