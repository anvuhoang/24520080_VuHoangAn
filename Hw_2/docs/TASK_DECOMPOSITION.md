# TASK_DECOMPOSITION.md — Lab 5 · Homework 2: Agentic WebMCP Evidence Copilot (WBS)

> Goal: one page for people and for browser agents: three typed WebMCP tools, a consent gate on the one that writes, `llms.txt` and prompt-injection boundaries.
> Stack: React 19 · Vite 7 · Express 5 · Zod 4 · plain JSX. All work follows [project-rules.md](project-rules.md).
> Source: Lab 5 deck, slides 20 and 31. Prompt numbers are the rows of [PROMPT_LOG.md](PROMPT_LOG.md).

---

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

## Choices that differ from the deck

| Deck | Here | Why |
| ---- | ---- | --- |
| `navigator.modelContext` | `document.modelContext`, old place as fallback | audit #1 |
| `unregisterTool()` on unmount | `AbortSignal`, old call as fallback | audit #2 |
| `client.requestUserInteraction()` | a confirmation dialog of the page | audit #3 |
| `import { client } from '@webmcp/runtime'` | no import, the browser provides the object | audit #4 |
| `readOnlyHint` at the top of the tool | inside `annotations` | audit #5 |
| `verifiedData` from the agent | numbers read from the server | audit #6 |

---

## Block 1 — Read-only evidence API

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 1.1 | P2 | Reels, telemetry, ban log and chat with a limit of 100 requests per minute | `server/src/app.js`, `data.js`, `index.js` |

---

## Block 2 — WebMCP tools and consent gate

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 2.1 | P3 | Zod schemas, sanitizer and the actions shared by buttons and tools | `client/src/agent/schemas.js`, `actions.js`, `security/sanitize.js` |
| 2.2 | P3 | Registry and hook with teardown by `AbortController` | `client/src/agent/webmcpRegistry.js`, `useWebMcpTools.js` |
| 2.3 | P3 | Consent dialog and panels | `client/src/components/`, `hooks.js`, `App.jsx` |
| 2.4 | P3 | Agent metadata and crawler rules | `client/public/llms.txt`, `robots.txt` |

---

## Block 3 — Real-browser check

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 3.1 | P4 | The tools through Edge's own `document.modelContext` | `client/scripts/browser-check.mjs` |

---

## Block 4 — Automated Test Suite (Flat `tests/`)

| Scope | Test Files |
| ----- | ---------- |
| Client (`client/tests/`) | `actions.test.js`, `App.test.jsx` |
| Server (`server/tests/`) | `app.test.js` |

---

## Commit Plan

| Commit | Hash | Scope | Description |
| ------ | ---- | ----- | ----------- |
| 1 | `aad5a7d` | `feat(hw2)` | read-only evidence API with a rate limit |
| 2 | `7f13867` | `feat(hw2)` | WebMCP tools with consent gate, llms.txt and browser check |
| 3 | `22635be` | `docs(hw2)` | rules, contract, prompt log, failure audit and verification |
