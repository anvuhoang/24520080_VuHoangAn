# TASK_DECOMPOSITION.md — Lab 5 · Homework 2: Agentic WebMCP Evidence Copilot

Source: Lab 5 deck, slide 20 (specification) and slide 31 (code contract).

## Contract specification (slide 31)

| Browser AI toolkit — `client/src/agent/webmcpRegistry.js` | Machine directory — `client/public/llms.txt` |
| --------------------------------------------------------- | -------------------------------------------- |
| `queryEvidenceTelemetry { reelId }` · `readOnlyHint: true` → `{ reelId, fps, verticalRecoilDeg, syncOffsetMs, frameDeltaMs }` | `GET /api/v2/reels/{id}/telemetry` |
| `compareBanTimeline { reelId }` · `readOnlyHint: true` → server log plus `secondsFromRecordingToFlag`, `hoursFromRecordingToBan`, `recordedBeforeFlag` | `GET /api/v2/reels/{id}/ban-log` |
| `draftCommunityAppeal { reelId, statement, claimed? }` · `readOnlyHint: false`, `consequentialHint: true` → `{ staged: true, reelId, note }` after the visitor's confirmation | Safety policy: every mutating tool waits for the visitor; nothing is sent or published |
| Read tools share a limit of 100 calls per minute | Read endpoints: 100 requests per minute and address (`429` with `Retry-After`) |
| A refusal is returned as `{ error }`; an aborted call rejects | Chat (`GET /api/v2/chat`) is marked UNTRUSTED |

`reelId` matches `^reel-\d{3}$`; `statement` has 10 to 500 characters. Crawler rules: `client/public/robots.txt`.

## Run

```bash
cd Hw_2/server && npm install && npm run dev    # API on http://localhost:3205
cd Hw_2/client && npm install && npm run dev    # page on http://localhost:5173
```

WebMCP is behind a flag in the browsers tried. Start Edge or Chrome with `--enable-features=WebMCP,WebMCPTesting`. Without it the page works the same, and the "Agent tool console" runs the same three tools.

## Blocks

| # | Block | Done when |
| - | ----- | --------- |
| 1 | Read-only API with a rate limit | the third request over a limit of 2 is `429` |
| 2 | Zod schemas, sanitizer, shared actions | bad, hidden-character and invented input is refused before the question |
| 3 | Registry and hook, teardown by `AbortController` | StrictMode registers each tool once; unmount removes all |
| 4 | Consent dialog | nothing stored after "no", Enter on first focus, or abort |
| 5 | `llms.txt`, `robots.txt` | both served as text |
| 6 | Real-browser check of the real WebMCP | `npm run check:browser` all PASS |

## Choices that differ from the deck

| Deck | Here | Why |
| ---- | ---- | --- |
| `navigator.modelContext` | `document.modelContext`, old place as fallback | audit #1 |
| `unregisterTool()` on unmount | `AbortSignal`, old call as fallback | audit #2 |
| `client.requestUserInteraction()` | a confirmation dialog of the page | audit #3 |
| `import { client } from '@webmcp/runtime'` | no import, the browser provides the object | audit #4 |
| `readOnlyHint` at the top of the tool | inside `annotations` | audit #5 |
| `verifiedData` from the agent | numbers read from the server | audit #6 |

## Commit plan

| # | Message | Paths |
| - | ------- | ----- |
| 1 | `feat(hw2): read-only evidence API with a rate limit` | `Hw_2/server` |
| 2 | `feat(hw2): WebMCP tools with consent gate, llms.txt and browser check` | `Hw_2/client` |
| 3 | `docs(hw2): rules, contract, prompt log, failure audit and verification` | `Hw_2/docs` |
