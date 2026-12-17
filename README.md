# eFScore: Sofascore-style analytics for eFootball

Track your eFootball matches the way Sofascore tracks real football: score, timeline, team stats, lineups on a pitch, per-player stats, and a real-life style **rating (3.0–10.0) for every player**.

## How data gets in

eFootball has no public API, so no third-party app can log in to your Konami account. eFScore reads **what your screen shows**:

| Platform | How |
|---|---|
| PC (Steam) | **Capture → Start screen share**. Pick the eFootball window and press *Grab frame* on the stats, player ratings and summary screens. |
| Mobile / console | Take screenshots of the same screens and upload them on **Capture**. |
| Squad / account | **Capture → My squad / account**. Screenshot your Game Plan or player list to import your players. |
| Anything | **+ Manual** to type a match by hand. |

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

## Privacy

- No backend. Matches, squad and cards are stored in your browser (localStorage). Use *Settings → Export backup* to move them between devices.
- Your Anthropic API key stays in your browser and is sent only to `api.anthropic.com`. Use your own device and set a spend limit on the key.

## Develop

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # rating + estimation tests
npm run build
```

Stack: Vite, React 19, TypeScript, React Router (hash routes for GitHub Pages), `@anthropic-ai/sdk`, zod.
Deploys to GitHub Pages on every push to `main` (`.github/workflows/deploy.yml`).

## Roadmap

- Automatic stats-screen detection while screen sharing (grab frames only when a stats screen is visible)
- Cloud sync and accounts (Supabase)
- Bigger player database with user-submitted cards
- Head-to-head and season charts

*Fan-made tool. Not affiliated with KONAMI or eFootball™.*
