# TASK_DECOMPOSITION.md — Lab 5 · Homework 1: Telemetry Reels (WBS)

> Goal: `#JusticeForHimassTanVuu` telemetry reels: a vertical feed with a recoil HUD and derived filters, and one signature per voter counted exactly once.
> Stack: React 19 · Vite 7 · Express 5 · Mongoose 8 · plain JSX. All work follows [project-rules.md](project-rules.md).
> Source: Lab 5 deck, slides 19 and 30. Prompt numbers are the rows of [PROMPT_LOG.md](PROMPT_LOG.md).

---

## Contract

| Request | Answer |
| ------- | ------ |
| `GET /api/v2/case` | `200` disclaimer, ban date, timeline |
| `GET /api/v2/reels` | `200` reels, newest first, each with `signedByMe`; sets the voter cookie |
| `POST /api/v2/reels/:id/signatures` | `201 { _id, endorsements, signedByMe }` · `400` bad id · `404` · `409 { error, endorsements }` already signed · `429` |
| `PATCH /api/v2/reels/:id/endorse` | the same handler (slide 19 names this one) |

## Choices that differ from the deck

| Deck | Here | Why |
| ---- | ---- | --- |
| `voterHash = sha256(req.ip + req.user.uid)` | HMAC of a server-issued voter id, no IP | see audit #2; this homework has no sign-in, so there is no `req.user` |
| Insert signature, then `$inc` | both inside a transaction | see audit #1 |
| Mongoose 8 | Mongoose 8, MongoDB driver pinned to 6.22.0 | see audit #5 |
| `calcZoneDelta` (not defined) | recoil minus the average of the same server | needed a definition |

---

## Block 1 — Signature API

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 1.1 | P2 | `EvidenceReel` and `AppealSignature` with the unique index `{ reelId, voterHash }` | `server/src/models/` |
| 1.2 | P2 | Signed voter cookie, HMAC fingerprint and rate limit | `server/src/middleware/voter.js`, `rateLimit.js` |
| 1.3 | P2 | Reels routes: transaction with `$inc` and signature, `409` on a duplicate | `server/src/routes/reels.js`, `app.js`, `index.js`, `seed.js` |

---

## Block 2 — Telemetry reels feed

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 2.1 | P3 | Scroll-snap feed with `IntersectionObserver` `0.75` and guarded `play()` | `client/src/components/ReelCard.jsx` |
| 2.2 | P3 | Recoil HUD with CSS marquee and `prefers-reduced-motion` | `client/src/components/RecoilTelemetryHud.jsx` |
| 2.3 | P3 | Filters derived during render, requests with `AbortController` | `client/src/components/FilterBar.jsx`, `utils/`, `hooks/useAsync.js` |

---

## Block 3 — Real-browser check

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 3.1 | P4 | Edge: axe, three widths, playback, signing | `client/scripts/browser-check.mjs` |

---

## Block 4 — Automated Test Suite (Flat `tests/`)

| Scope | Test Files |
| ----- | ---------- |
| Client (`client/tests/`) | `utils.test.js`, `ReelCard.test.jsx`, `App.test.jsx` |
| Server (`server/tests/`) | `endorse.test.js`, `voter.test.js` |

---

## Commit Plan

| Commit | Hash | Scope | Description |
| ------ | ---- | ----- | ----------- |
| 1 | `4670a2b` | `feat(hw1)` | reels API with one signature per voter in a transaction |
| 2 | `9566193` | `feat(hw1)` | telemetry reels feed with HUD, filters and browser check |
| 3 | `4c71030` | `docs(hw1)` | rules, decomposition, prompt log, failure audit and verification |
