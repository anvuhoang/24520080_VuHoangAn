# PROMPT_LOG.md — Lab 6 · Mini project (S3T Pulse)

> AI assistant: Claude Code (VS Code extension). Dates only, no times. Prompts were written by the assistant from the owner's request; files were generated in batches and then checked by running them.

| # | Date | Block | Prompt | Result | Changes after the checks |
| - | ---- | ----- | ------ | ------ | ------------------------ |
| 1 | 2026-12-24 | 1 | Read the mini-project slides (40–46) and the rubric; put everything in one folder with the same process as the homeworks.<br>Done when: one workspace type-checks and the inherited tests pass. | Modified | The three homeworks became one workspace: `packages/contracts`, `apps/api`, `apps/web`, `packages/mcp-audit`, `tests/e2e`. |
| 2 | 2026-12-24 | 2 | Contracts for reels, dossiers, events, tracker, kind-aware media, `clientRequestId`.<br>Done when: invalid and hostile inputs are refused. | Modified | `parsePulseEvent` used `in` and threw for `'constructor'` (B1). 82 tests. |
| 3 | 2026-12-24 | 3 | API: reels, dossiers and an atomic petition counter, tracker, change streams to Pusher, strict headers, static serving.<br>Done when: a burst of signatures counts exactly. | Modified | Change-stream `init` never fired (B2); the counter needed a transaction and a unique row (B3). 116 tests. |
| 4 | 2026-12-24 | 4–5 | Web: one reducer in a Split Context, router, evidence, reels with a telemetry HUD, dossiers and petition, the tracker, sliding drawer.<br>Done when: no refetch on an event, one card per `_id`. | Modified | The total must only grow (B4); retries must keep the request id (B5). 131 tests. |
| 5 | 2026-12-24 | 6 | WebMCP adapter, consent dialog, `llms.txt`.<br>Done when: the write never runs without a yes. | Accepted | The adapter looks for `document.modelContext` and `navigator.modelContext`; consent is always our own dialog. |
| 6 | 2026-12-24 | 7 | Lazy Sentry, error boundary, Web Vitals.<br>Done when: nothing starts without a DSN. | Accepted | Tests use a fake Sentry; a real delivery was not run. |
| 7 | 2026-12-24 | 8 | End-to-end on a local stack that serves the built web through the API, with a replica set, an administrator, and a Cloudinary double that also takes video.<br>Done when: reels, petition, tracker, WebMCP, headers and axe pass in a real browser. | Modified | Found the 375 px overflow (B6); the video fixture had to be built by hand (B8); CORS and CSP tests corrected (B9, B10). 20 tests, in Chrome and in Chromium. |
| 8 | 2026-12-24 | 9 | Lighthouse on the local build; eleven one-line mutations of the key rules.<br>Done when: every change is caught. | Modified | Lighthouse found the Google script blocked by the CSP (B7). All eleven mutants were caught. |
| 9 | 2026-12-24 | 10 | README, AGENTS.md, this audit, the CI matrix.<br>Done when: the YAML parses and the lockfile is in sync. | Accepted | `Mini_Project` added to the matrix; CI not yet run on this commit. |
