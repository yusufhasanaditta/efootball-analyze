# eFScore: Sofascore-style analytics for eFootball

Track your eFootball matches the way Sofascore tracks real football: score, timeline, team stats, lineups on a pitch, per-player stats, and a real-life style **rating (3.0–10.0) for every player**.

## How data gets in

eFootball has no public API, so no third-party app can log in to your Konami account. eFScore reads **what your screen shows**:

| Platform | How |
|---|---|
| PC (Steam) | **Capture → Start screen share**. Pick the eFootball window. With *Auto-grab stats screens* on, eFScore keeps a frame each time a new page settles on screen (local motion detection, no API cost). You can also press *Grab frame now*. |
| Mobile / console | Take screenshots of the same screens and upload them on **Capture**. |
| Squad / account | **Capture → My squad / account**. Screenshot your Game Plan or player list to import your players. |
| Anything | **Manual entry** to type a match by hand. |

The screenshots are read by Claude vision (`claude-opus-5-5`, structured JSON output). You check and edit the result, then save.

What eFootball shows per player (rating, goals, assists) is used as-is. Per-player passes, shots, tackles and the rest aren't shown by the game, so they are **estimated from team totals by position** and marked *est.* in grey italics.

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
- Your Anthropic API key stays in your browser. It is never synced or exported and is sent only to `api.anthropic.com`. Use your own device and set a spend limit on the key.

## Develop

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # rating, estimation, sync-merge and auto-grab tests
npm run build
```

Stack: Vite, React 19, TypeScript, React Router (hash routes for GitHub Pages), `@anthropic-ai/sdk`, zod, `@supabase/supabase-js` (lazy-loaded).
Deploys to GitHub Pages on every push to `main` (`.github/workflows/deploy.yml`).

## Player database

About 330 starter cards from ~35 clubs and 31 managers ship with the app (`src/data/players.ts`, `src/data/seed.ts`). Overall values are approximate. Add your own cards, or load cards other users shared when cloud sync is on.

## Roadmap

- Head-to-head and season charts
- Stats-screen classifier to skip menus and pause screens during auto-grab

*Fan-made tool. Not affiliated with KONAMI or eFootball™.*
