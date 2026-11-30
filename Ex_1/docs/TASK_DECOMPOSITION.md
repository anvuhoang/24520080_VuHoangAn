# TASK_DECOMPOSITION.md — Lab 5 · Exercises 0–3 & Sprints 1–3 (WBS)

> Goal: `#JusticeForHimassTanVuu` Real-Time & Agentic Evidence Hub — integrating Pure `useReducer` + Split Context (Ex 0.1), Zero-Effect Derived Pagination + CSS `@container` Queries (Ex 0.2 / Sprint 1), 60fps Vertical Reels with `IntersectionObserver` + Express 5 / Mongoose 8 Atomic `$inc` (Ex 1.1–1.2 / Sprint 2), Leak-Free WebSocket + Change Streams + Firebase v10+ Auth (Ex 2.1–2.2), and W3C WebMCP Agentic Tools with Human-in-the-Loop Consent + `llms.txt` (Ex 3.1–3.2 / Sprint 3).
> Stack: React 19 · Vite 7 · Express 5 · Mongoose 8 · plain JSX. All work follows [project-rules.md](project-rules.md).
> Source: Lab 5 deck, slides 6–18 & 22–28.

---

## Block 1 — Exercise 0.1 & 0.2 / Sprint 1: Pure `useReducer`, Split Context & Zero-Effect Pagination

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 1.1 | P1 | Pure `appReducer` & initial state + domain evidence seed (`INITIAL_CLIPS`) | `client/src/context/appReducer.js` |
| 1.2 | P2 | Split `AppStateContext` + `AppDispatchContext` provider with `dataset.theme` effect | `client/src/context/AppProvider.jsx` |
| 1.3 | P3 | `ThemeToggle` & `TabNav` (dispatch-only consumers that never re-render on page/message shifts) | `client/src/components/ThemeToggle.jsx`, `ThemeToggle.module.css` |
| 1.4 | P4 | Pure derived pagination & filtering helpers (`deriveVisibleEvidence`) | `client/src/utils/pagination.js` |
| 1.5 | P5 | `EvidenceCard` & `EvidenceGrid` with zero-effect derived pagination, `@container` queries, `key={clip._id}` | `client/src/components/EvidenceCard.jsx`, `EvidenceCard.module.css`, `EvidenceGrid.jsx`, `EvidenceGrid.module.css` |

---

## Block 2 — Exercise 1.1 & 1.2 / Sprint 2: 60fps Vertical Reels & Express 5 / Mongoose 8 Atomic `$inc`

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 2.1 | P6 | `EvidenceReel` Mongoose 8 schema & model (`endorsements: Number`, compound index) | `server/models/EvidenceReel.js` |
| 2.2 | P7 | Express 5 async reels router (`GET /api/v2/reels`, `PATCH /api/v2/reels/:id/endorse` atomic `$inc`) | `server/routes/reels.js` |
| 2.3 | P8 | `ReelCard` & `ReelsFeed` with `IntersectionObserver({ threshold: 0.75 })`, `scroll-snap-type: y mandatory`, GPU marquee + `prefers-reduced-motion` | `client/src/components/ReelCard.jsx`, `ReelsFeed.jsx`, `Reels.module.css` |

---

## Block 3 — Exercise 2.1 & 2.2: Leak-Free WebSocket, Change Streams & Firebase v10+ Auth

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 3.1 | P9 | `Message` Mongoose 8 schema & `verifyFirebaseToken` Express 5 Bearer guard (HTTP 401 on invalid) | `server/models/Message.js`, `server/middleware/verifyFirebaseToken.js` |
| 3.2 | P10 | MongoDB Change Stream watcher (`Message.watch` -> `pusher.trigger`) + messages router + Express app | `server/changeStream.js`, `server/routes/messages.js`, `server/app.js`, `server/index.js` |
| 3.3 | P11 | Firebase v10+ modular client (`lib/firebase.js`) & leak-free `useRealtimeRoom` (`[roomId, dispatch]` only, full teardown) | `client/src/lib/firebase.js`, `client/src/hooks/useRealtimeRoom.js` |

---

## Block 4 — Exercise 3.1 & 3.2 / Sprint 3: Agentic WebMCP, `llms.txt` & Real-Time Chat Workspace

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 4.1 | P12 | `useEvidenceMcp` (read-only `searchEvidenceClips`) & `useWebMcpChatTools` (`sendSupportMessage` with `client.requestUserInteraction()`) | `client/src/hooks/useEvidenceMcp.js`, `client/src/hooks/useWebMcpChatTools.js` |
| 4.2 | P13 | Agent metadata `/public/llms.txt` & `/public/robots.txt` | `client/public/llms.txt`, `client/public/robots.txt` |
| 4.3 | P14 | `ChatWorkspace` (`@container` drawer at 600px, `aria-live="polite"`, 44×44px targets) & root `App.jsx` integration | `client/src/components/ChatWorkspace.jsx`, `ChatWorkspace.module.css`, `client/src/App.jsx`, `App.module.css` |

---

## Block 5 — Automated Test Suite (Flat `tests/`)

| Scope | Test Files |
| ----- | ---------- |
| Client (`client/tests/`) | `appReducer.test.js`, `AppProvider.test.jsx`, `pagination.test.js`, `EvidenceGrid.test.jsx`, `ReelCard.test.jsx`, `useRealtimeRoom.test.jsx`, `webMcpHooks.test.jsx`, `ChatWorkspace.test.jsx`, `App.test.jsx` |
| Server (`server/tests/`) | `reels.test.js`, `messages.test.js`, `changeStream.test.js` |

---

## Commit Plan

| Commit | Hash | Scope | Description |
| ------ | ---- | ----- | ----------- |
| 1 | `64d87d6` | `chore(ex1)` | scaffold lab 5 client and server with rules and env example |
| 2 | `777269b` | `docs(ex1)` | add task decomposition and initial prompt log |
| 3 | `07a6818` | `feat(ex1)` | add pure reducer, split context and zero-effect evidence grid (Sprint 1) |
| 4 | `5fbe0c8` | `feat(ex1)` | add 60fps vertical reels and Mongoose 8 atomic $inc backend (Sprint 2) |
| 5 | `7287c75` | `feat(ex1)` | add leak-free WebSocket hook, Change Streams and Firebase v10+ auth guard |
| 6 | `ad5b0d4` | `feat(ex1)` | add WebMCP agentic hooks, llms.txt and ChatWorkspace (Sprint 3) |
| 7 | `5f0223b` | `test(ex1)` | add client and server unit and integration tests |
| 8 | pending | `docs(ex1)` | add AI failure audit, lessons learned and record commit hashes |
