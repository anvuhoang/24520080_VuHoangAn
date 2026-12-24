# TASK_DECOMPOSITION.md — Lab 6 · Mini project (S3T Pulse)

| Block | Work | Done when |
| ----- | ---- | --------- |
| 1 | Scaffold one workspace from the homework code: contracts, api, web, mcp-audit, e2e | the merged workspace type-checks and the inherited tests pass |
| 2 | Contracts: kind-aware media rules, reel and telemetry, dossier, pulse events, tracker state, `clientRequestId` | 82 contract tests |
| 3 | API: reels, dossiers and petition (`$inc` + unique row in a transaction), tracker, idempotent create, change streams → Pusher, security headers, static serving | 116 API tests on an in-memory replica set |
| 4 | Web state: pure reducer, Split Context, loaders, realtime merge | reducer tests, no DOM |
| 5 | Web pages: evidence, reels with player and telemetry HUD, dossiers and petition, Man Dan FC tracker, router, sliding drawer | page tests |
| 6 | Agents in the browser: WebMCP adapter, consent dialog, `llms.txt` | the write never runs without Allow (tests, mutation check) |
| 7 | Observability: lazy Sentry, error boundary, Web Vitals | unit tests with a fake Sentry |
| 8 | End-to-end on a local stack (replica set, Auth emulator, Cloudinary and Pusher doubles, the real API serving the built web) | 20 Playwright tests, in Chrome and in Playwright's Chromium |
| 9 | Lighthouse on the local build; mutation checks | scores and results recorded in the README and the audit |
| 10 | Documents, README, CI matrix | `npm run verify` passes; CI run pending |
