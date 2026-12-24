# Lab 6 · Mini project — S3T Pulse, a verified civic and media hub

Written for: the lecturer marking the Lab 6 mini project, and anyone who wants to run or review it.

One site, two themes: **#JusticeForHimassTanVuu** (verified evidence, Handcam POV reels with a live Recoil Telemetry HUD, dossiers with a petition) and **Man Dan FC** (a fictional club: consecutive-defeat counter, points gap to the team second from the bottom, a matchday reaction feed). Everything updates live for every open page.

## Live

**https://two4520080-vuhoangan-3.onrender.com/** — one Render web service (free plan): the API serves the built web app, so the page and `/api` share one origin. Root `Mini_Project`, build `npm ci --include=dev && npm run build -w @s3t/web` (`--include=dev` because `NODE_ENV=production` would skip Vite), start `node apps/api/src/index.ts`; the Firebase service account is a Render secret file. A free service sleeps when idle: the first request after a pause can take about a minute.

Checked on 2026-12-25 with `curl`, Lighthouse and Microsoft Edge:

| Check | Result |
| ----- | ------ |
| `/`, `/tracker` (deep link), `/llms.txt` | 200 |
| `/api/health`; posts, reels, dossiers, tracker | `{"ok":true}`; all 200, from MongoDB Atlas (database `s3t`) |
| Demo data | loaded with `seed-cli.ts` against the live database: 4 matches, 1 dossier; the live tracker shows them |
| Security headers | CSP `default-src 'self'; script-src 'self'` with no `unsafe-*` and no test-double origins; `nosniff`, `no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-site` |
| CORS | allows exactly `https://two4520080-vuhoangan-3.onrender.com` |
| Bearer guard | `POST /api/v2/media/sign` without a token: 401 |
| Build settings | the bundle carries the Firebase web settings (project `hw3-lab5`) and the Pusher key; no Sentry DSN is set, so Sentry is not loaded |
| Lighthouse 13.9.1 on the live site (mobile, headless), `/`, `/reels`, `/dossiers`, `/tracker` | accessibility **100, 100, 100, 100**; best practices 96 (missing source maps, one CSP inspector issue); SEO 100; performance 81, 100, 88, 84 |
| Not tried on the live site | signing in, publishing, a real upload, a real Pusher event, the petition |

## What the brief asks, and where it is

| Requirement (slides 40–46) | Where |
| -------------------------- | ----- |
| React 19 `createRoot`, React Router v7 with `/dossier/:id` | `apps/web/src/main.tsx`, `App.tsx`, `dossier/DossierPage.tsx` |
| TypeScript strict, Zod at every boundary | whole repo; `packages/contracts/` is shared by web, api and tests |
| Split Context with a pure `useReducer` | `apps/web/src/state/hubReducer.ts` (pure, tested without a DOM) and `HubContext.tsx` (state and dispatch in two contexts) |
| Native `<dialog>`, `@container` sliding drawer | `layout/Drawer.tsx`, `layout/Layout.module.css` (links inline from 48rem of container width, a drawer below) |
| 60 fps Handcam POV reels, live Recoil Telemetry HUD | `reels/ReelPlayer.tsx`, `reels/RecoilHud.tsx` (see "About 60 fps") |
| Atomic `$inc` petition counter, Pusher real time | `apps/api/src/routes/dossiers.ts` (transaction + unique row), `changeStreams.ts` → `realtime.ts`, one channel `pulse` |
| Man Dan FC: streak counter, second-from-bottom delta, reaction feed | `apps/web/src/tracker/`, rules in `packages/contracts/src/football.ts` (shared with the API) |
| Firebase Bearer guard (401), Express 5, Mongoose 8 | `apps/api/src/auth.ts`, `app.ts`, `models.ts` |
| Cloudinary signed direct upload, no media through the API | `apps/api/src/routes/media.ts`, `cloudinary.ts`; `apps/web/src/upload/` (images and video) |
| Strict CSP, HSTS, nosniff, CORS allow-list | `apps/api/src/security.ts`, `app.ts` |
| Post / Reel / Streak data indexed on `createdAt` and `clientRequestId` | `apps/api/src/models.ts`: posts, reels, dossiers and reactions on `{createdAt:-1,_id:-1}`; posts, reels and reactions unique on `(authorUid, clientRequestId)` (partial); matches, which carry the streak, on `{date:-1,_id:-1}` because a result is ordered by its match day; signatures unique on `(dossierId, uid)` |
| WebMCP with consent gates, `/public/llms.txt` | `apps/web/src/webmcp/`, `apps/web/public/llms.txt` |
| MCP server v2 + `ToolLoopAgent` bounded by `stopWhen`, documented in `AGENTS.md` | `packages/mcp-audit/`, `AGENTS.md` |
| CI/CD | `.github/workflows/ci.yml` at the repository root (this folder is in its matrix) |
| Sentry: error boundary and Core Web Vitals | `apps/web/src/observability.ts`, `ErrorBoundary.tsx` |
| `AI_FAILURE_AUDIT.md` | [`AI_FAILURE_AUDIT.md`](AI_FAILURE_AUDIT.md) |
| Bonus: idempotency with `clientRequestId` | done (posts, reels, reactions) |
| Bonus: Postgres, remote MCP pull-request reviewer | **not built** |

## Run it

```bash
npm ci
npm run verify      # typecheck, lint, tests, audit, end-to-end
```

Node 22.18 or newer. `npm run e2e` starts a whole local stack by itself (in-memory MongoDB replica set, the official Firebase Auth emulator, a Cloudinary double that checks signatures and magic bytes, a fake Pusher) and serves the built web **through the API**, so the page and `/api` share one origin and the real security headers apply. Locally it uses the installed Chrome; with `CI=1` it uses Playwright's Chromium (`npx playwright install chromium`).

### With your own services

1. `apps/api/.env.example` → `apps/api/.env`, `apps/web/.env.example` → `apps/web/.env.local`, filled in by you. The Cloudinary **API secret**, the Pusher **secret** and the database URI go only in `apps/api/.env`; the web file holds public identifiers only.
2. MongoDB must be a **replica set** (Atlas is one): change streams and the petition transaction need it. Put a database name in the URI, otherwise data goes to the database called `test`.
3. `npm run seed -w @s3t/api` loads four demo matches and one sample dossier (nothing is added if data exists).
4. `npm run build -w @s3t/web`, then run the API with `WEB_DIST=../web/dist` (and `NODE_ENV=production` when it is behind https). `ADMIN_UIDS` lists the Firebase uids that may add dossiers and match results.

## The pieces, briefly

- **One state, one reducer.** The first page, the user's own action and a real-time event all end in `hubReducer`, which merges by `_id`; an event never causes a refetch. A petition total can only grow, so a late event cannot move the counter back.
- **Events** have one channel (`pulse`) and five names (`post.inserted`, `reel.inserted`, `petition.updated`, `match.inserted`, `reaction.inserted`), each with a Zod schema. `parsePulseEvent` drops an unknown name or a wrong shape.
- **Upload:** the browser asks `POST /api/v2/media/sign` (`kind: image|video`), posts a native `FormData` straight to Cloudinary, then calls `POST /api/v2/posts` or `/reels` with the `publicId` and a `clientRequestId`. The API looks the file up at Cloudinary, checks its real size and format, and builds the URL itself. A retry reuses the request id, so it cannot create a second copy.
- **Petition:** one transaction increments the dossier (`$inc`) and inserts a unique `(dossierId, uid)` row; the second try of a person answers `alreadySigned` and counts nothing.
- **Agents:** see [`AGENTS.md`](AGENTS.md). In the page, three read-only tools and `sign_petition`, which waits for a person to press Allow. In the repository, three MCP tools and a QA agent limited to 15 steps with approval before any write.

## About 60 fps

The app does not encode or promise 60 fps video: a reel plays whatever file was uploaded. What it does: the HUD runs on `requestAnimationFrame`, moves its crosshair by writing a style (not through React state, which would render 60 times a second), refreshes its readout twice a second, and **shows the rate it actually measures**. In the end-to-end test a synthetic clip (one VP8 frame repeated at 16 ms) plays in headless Chrome and the HUD measures at least 20 fps; that is a check that the loop runs, not a claim about any camera footage.

## What was run, and what it showed (2026-12-24)

| Check | Result |
| ----- | ------ |
| `npm run typecheck`, `npm run lint` | clean, zero warnings |
| Unit and integration tests | **445 pass**: contracts 82, MCP + agent 116, API 116 (on an in-memory replica set), web 131 |
| `npm run audit` | our MCP server lists 3 tools with the right annotations and finds no secret in 5 source folders |
| End-to-end (Playwright) | **20 pass** in installed Chrome and **20 pass** in Playwright's Chromium (the browser CI uses): empty feed and axe; sign-in dialog focus trap; image upload with an optimistic card; retry; live post; refused uploads; layout at 375/768/1440 px; axe on all five pages at desktop and phone width; drawer; a real video upload, playback and HUD; live reel; live petition and tracker; reactions; the WebMCP consent gate; headers, CORS and `llms.txt`; an injected inline script blocked by the CSP |
| Mutation check | 11 one-line breakages of the key rules (details in the audit): **all caught** |
| Lighthouse 13.9.1 on the local build (mobile emulation, headless Chrome), pages `/`, `/reels`, `/dossiers`, `/tracker` | accessibility **100, 100, 100, 100**; best practices **96** (a missing source map; one CSP inspector issue with no detail); SEO 100; performance 100, 100, 88, 100 |
| GitHub Actions (2026-12-25) | first run: Mini_Project job red, the e2e web server timed out after 240 s with no output after the web build (cause not visible: Playwright drops the server's stdout). The stack now logs every step to stderr and bounds the build and seed; the next run (commit `64089b6`) was **green for all five jobs**, the stack ready in 4 s and **20/20 e2e** passing in CI |
| Bundle | main chunk 564 kB (170 kB gzip: React, Firebase); Sentry is a separate 479 kB chunk fetched only when a DSN is set |


