# Lab 6 · Homework 6 — Man Dan FC live streak tracker

Written for: the lecturer marking Homework 6, and anyone who wants to run or deploy it.

Man Dan FC is a fictional club. The page shows, live:

1. **the consecutive-defeat counter** (the streak that ends at the latest match),
2. **the gap to the team second from the bottom** of the table (points above or below),
3. **fan reactions** to the latest match, as a strip of stories, and a form to add one.

When a result is recorded, every open browser updates at once (server-sent events), with no reload and no new request.

## Live URL

**https://man-dan-fc-tracker.onrender.com/** — one Render web service (free plan): the API serves the built web app. `render.yaml` describes it; steps are in [Deploy](#deploy). A free service sleeps when idle, so the first request after a pause can take about a minute.

## Layout

```
contracts/  Zod schemas and the pure rules (streak, standings, gap), shared by web and api
api/        Express 5: GET /api/state, GET /api/stream (SSE), POST /api/matches (Bearer), POST /api/reactions
web/        React 19 + TypeScript strict (Vite), Sentry, Core Web Vitals
e2e/        Playwright against the production build served by the real API
docs/       project rules, decomposition, prompt log, failure audit
```

```
browser ── EventSource /api/stream ──► api ──► store (in memory)
   │                                    ▲
   └─ POST /api/reactions ──────────────┘      admin ── POST /api/matches (Bearer ADMIN_TOKEN)
```

## How the numbers are defined

- **Streak:** matches sorted newest first (date, then id); count defeats until the first win or draw. No matches: 0. Tested in `contracts/tests/football.test.ts` (order of input, draws, same-day matches, long runs, immutability).
- **Second from the bottom:** table ranked by points, goal difference, goals scored, name. The line is the team at position `n − 1`. Delta = our points − their points. If we are that team, delta is 0 and the page says so. With fewer than three teams, no line is shown. This is my reading of "2nd-from-bottom standings delta"; if the brief meant something else, the rule is one function (`relegationGap`).
- **Recording a result** changes two rows (ours and the opponent's) with `applyResult`; an unknown opponent is refused before anything is stored.

## Run it (inside `Homework/Hw_6/`)

```bash
npm ci
npm run verify          # tsc --noEmit, ESLint, Vitest, headless Playwright
```

Development with two terminals:

```bash
cp api/.env.example api/.env       # put your own ADMIN_TOKEN in it (16+ characters)
npm run start -w @hw6/api          # API on :3008
npm run dev -w @hw6/web            # web on :5173, proxies /api
```

Record a result (replace the token with yours):

```bash
curl -X POST http://localhost:3008/api/matches -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"date":"2026-04-05","opponent":"Westfield","home":false,"goalsFor":0,"goalsAgainst":2}'
```

## Monitoring (Sentry)

`@sentry/react` with `browserTracingIntegration()`, `tracePropagationTargets` limited to this origin and `/api/`, `sendDefaultPii: false`. LCP, INP and CLS come from `web-vitals` and are sent with `Sentry.setMeasurement` (milliseconds, milliseconds, no unit).

Without `VITE_SENTRY_DSN` nothing starts and the library is not even downloaded (dynamic import). A DSN is a public identifier that only allows sending events; it is not a secret, but it is kept out of git anyway (`web/.env.example`).

## Checks

| Gate | Result when this was written |
| ---- | ---------------------------- |
| `tsc --noEmit` (strict) | clean |
| ESLint, zero warnings | clean |
| Vitest | 25 contract + 18 API + 19 web tests pass |
| Playwright (headless Chrome), axe WCAG 2.2 AA | 8 tests pass |
| Lighthouse 12 (local, production build, headless) | accessibility 100, performance 100, best practices 100, SEO 100 |
| Lighthouse 12 on the live URL (headless) | accessibility 100, performance 98, best practices 100, SEO 100 (LCP 1.7 s, CLS 0) |
| CI | `.github/workflows/ci.yml` at the repository root runs the gates for every project |

The first Lighthouse run scored performance 0.70 (a 790 kB script, uncompressed). Two changes fixed it: Sentry is loaded only when configured, and the server compresses responses.

## Deploy

1. Push the branch. (If the service already exists, set Settings → Root Directory to `Homework/Hw_6`.) In Render: **New → Blueprint**, choose the repository; it reads `Homework/Hw_6/render.yaml`.
2. Render generates `ADMIN_TOKEN` (see it in the dashboard; it is how you record results).
3. Optional: create a Sentry project (free), copy its DSN into `VITE_SENTRY_DSN` in the Render dashboard, redeploy (it is read at build time).
4. Put the live URL in this README, then run Lighthouse against it, not only against localhost.

## Not verified

- **Sentry:** the deployed build has a DSN (the live page loads the Sentry chunk and its bundle contains the Sentry ingest address), but I did not see an event arrive in the Sentry dashboard, so delivery is not confirmed. The unit tests check the configuration and the measurements with a double.
- **Data is in memory.** A restart (a free Render service sleeps) returns to the seed. That is fine for a demo, not for a real club.
- The fan-reaction endpoint has no rate limit.
