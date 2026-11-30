# PROMPT_LOG.md — Lab 5 · Exercise 1

> AI assistant: Antigravity. Batches executed following `TASK_DECOMPOSITION.md`.
> Dates only (`2026-11-30`), no timestamps.
> Result: **Accepted** = used as generated · **Modified** = edited by hand or re-verified.

| # | Date | Task ID | Prompt | Result | Manual changes | Commit |
|---|------|---------|--------|--------|----------------|--------|
| 1 | 2026-11-30 | 0.1 | Scaffold Lab 5 client (React 19, Vite 7, Vitest 5) and server (Express 5, Mongoose 8) with `.env.example` and `project-rules.md`. | Accepted | Configured `:root` dark/light theme tokens, `44px` tap targets, and Lab 5 rules 5–7. | `64d87d6` |
| 2 | 2026-11-30 | 0.2 | Write `TASK_DECOMPOSITION.md` and initialize `PROMPT_LOG.md`. | Accepted | Defined 5-block WBS and 8-commit plan. | `777269b` |
| 3 | 2026-11-30 | 1.1–1.5 | Implement Ex 0.1–0.2 / Sprint 1: `appReducer.js`, split `AppProvider.jsx`, dispatch-only `ThemeToggle.jsx`, pure `pagination.js`, `EvidenceCard.jsx`, and `@container` `EvidenceGrid.jsx`. | Accepted | Zero `<div>`/`<span>`, `dataset.theme` effect, zero-effect derived pagination. `vite build` passed in 846ms. | `07a6818` |
| 4 | 2026-11-30 | 2.1–2.3 | Implement Ex 1.1–1.2 / Sprint 2: `EvidenceReel.js` Mongoose 8 schema, `reels.js` atomic `$inc` PATCH route, `ReelCard.jsx` (`IntersectionObserver`), `ReelsFeed.jsx`, and `Reels.module.css` (`100dvh`, GPU marquee + `prefers-reduced-motion`). | Accepted | `vite build` passed in 859ms. | `5fbe0c8` |
| 5 | 2026-11-30 | 3.1–3.3 | Implement Ex 2.1–2.2: `Message.js`, `verifyFirebaseToken.js` Bearer guard, `changeStream.js`, `messages.js`, `app.js`, `index.js`, modular `lib/firebase.js`, and leak-free `useRealtimeRoom.js`. | Accepted | Restricted `useRealtimeRoom` deps to `[roomId, dispatch, createClient]` with full teardown. | `7287c75` |
| 6 | 2026-11-30 | 4.1–4.3 | Implement Ex 3.1–3.2 / Sprint 3: `useEvidenceMcp.js`, `useWebMcpChatTools.js` (`requestUserInteraction`), `/public/llms.txt`, `/public/robots.txt`, `ChatWorkspace.jsx` (`@container` drawer at 600px), and root `App.jsx`. | Accepted | Zero `<div>`/`<span>`, zero hex in module CSS; `vite build` passed in 1.37s. | `ad5b0d4` |
| 7 | 2026-11-30 | 5.1–5.2 | Write 9 client test files (13 tests) and 3 server test files (7 tests) covering Split Context isolation, `IntersectionObserver`, 25-msg WebSocket leak check, 10-way concurrent `$inc`, Firebase 401 guard, Change Streams, and WebMCP consent gate. | Modified | Fixed `ReelCard.jsx` (`src={videoUrl || undefined}`) and `waitFor` in `ReelCard.test.jsx`. Client 13/13 + Server 7/7 passed. | `5f0223b` |

---

## Lessons Learned

1. **Split Context Prevents Sibling Render Cascades**: Separating `AppStateContext` from `AppDispatchContext` guarantees that dispatch-only controls like `ThemeToggle` have 0 wasted re-renders when pagination or chat messages update (`AppProvider.test.jsx`).
2. **Derived Pagination Eliminates `useEffect` Stale Frames**: Computing `filtered`, `totalPages`, and `visibleItems` synchronously during render via `deriveVisibleEvidence` removes secondary state sync effects completely.
3. **Atomic `$inc` Protects Concurrent Counters**: Replacing read-modify-write with MongoDB `findByIdAndUpdate(..., { $inc: { endorsements: 1 } })` preserves 100% accuracy under simultaneous requests (`reels.test.js`).
4. **WebSocket Hooks Must Never Depend on Message Arrays**: Restricting `useRealtimeRoom` dependencies to `[roomId, dispatch]` keeps exactly 1 active socket across 25+ messages (`useRealtimeRoom.test.jsx`).
5. **Agentic WebMCP Tools Require Explicit Human Consent**: Mutating tools registered via `navigator.modelContext.registerTool` must gate execution behind `client.requestUserInteraction()` and clean up with `unregisterTool()` on unmount (`webMcpHooks.test.jsx`).
