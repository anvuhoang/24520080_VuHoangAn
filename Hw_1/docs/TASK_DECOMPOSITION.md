# TASK_DECOMPOSITION.md — Lab 5 · Homework 1: #JusticeForHimassTanVuu Telemetry Reels

Source: Lab 5 deck, slide 19 (specification) and slide 30 (code contract).

## Contract

| Request | Answer |
| ------- | ------ |
| `GET /api/v2/case` | `200` disclaimer, ban date, timeline |
| `GET /api/v2/reels` | `200` reels, newest first, each with `signedByMe`; sets the voter cookie |
| `POST /api/v2/reels/:id/signatures` | `201 { _id, endorsements, signedByMe }` · `400` bad id · `404` · `409 { error, endorsements }` already signed · `429` |
| `PATCH /api/v2/reels/:id/endorse` | the same handler (slide 19 names this one) |

## Blocks

| # | Block | Done when |
| - | ----- | --------- |
| 1 | Models `EvidenceReel`, `AppealSignature` with the unique index `{ reelId, voterHash }` | a second signature is refused by MongoDB |
| 2 | Voter cookie, rate limit | forged cookie replaced; same fingerprint from another address |
| 3 | Endorsement in a transaction, `409` on E11000 | 10 concurrent requests of one voter count once; 10 voters count 10; a failed insert leaves nothing |
| 4 | Reels feed: scroll-snap `100dvh`, IntersectionObserver `0.75`, guarded `play()` | one reel plays at a time in a real browser |
| 5 | Telemetry HUD: NOMINAL ≥ 59.4, MARGINAL ≥ 55, else DESYNC; marquee | boundaries tested; marquee stops with the video and with reduced motion |
| 6 | Filters by player and stage, derived while rendering; requests with `AbortController` | filtering sends no request; unmount aborts |
| 7 | Browser check: axe, three widths, playback, signing | `npm run check:browser` all PASS |

## Choices that differ from the deck

| Deck | Here | Why |
| ---- | ---- | --- |
| `voterHash = sha256(req.ip + req.user.uid)` | HMAC of a server-issued voter id, no IP | see audit #2; this homework has no sign-in, so there is no `req.user` |
| Insert signature, then `$inc` | both inside a transaction | see audit #1 |
| Mongoose 8 | Mongoose 8, MongoDB driver pinned to 6.22.0 | see audit #5 |
| `calcZoneDelta` (not defined) | recoil minus the average of the same server | needed a definition |

## Commit plan

| # | Message | Paths |
| - | ------- | ----- |
| 1 | `feat(hw1): reels API with one signature per voter in a transaction` | `Hw_1/server` |
| 2 | `feat(hw1): telemetry reels feed with HUD, filters and browser check` | `Hw_1/client` |
| 3 | `docs(hw1): rules, decomposition, prompt log, failure audit and verification` | `Hw_1/docs` |
