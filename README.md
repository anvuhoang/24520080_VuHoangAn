# Lab 5 — Pure Reducer, Real-Time Streams & Agentic WebMCP (UIT)

**Student:** Vũ Hoàng An (24520080) · **Course:** Web programming, University of Information Technology, VNUHCM · **Branch:** `lab-5`

## Where is what

| Folder | Scope | What it is | Tests |
| ------ | ----- | ---------- | ----- |
| [`Ex_1/`](Ex_1) | Exercises 0–3 & Sprints 1–3 | `#JusticeForHimassTanVuu` Evidence & Real-Time Hub: Pure `useReducer` + Split Context (`AppStateContext` / `AppDispatchContext`), zero-effect derived pagination + CSS `@container` grid, 60fps vertical reels (`IntersectionObserver`) + Express 5 / Mongoose 8 atomic `$inc`, leak-free Pusher WebSocket hook + MongoDB Change Streams + Firebase v10+ Bearer guard, and W3C WebMCP (`searchEvidenceClips`, `sendSupportMessage` with `requestUserInteraction`) + `/public/llms.txt`. | client 13 + server 7 (20 passed) |
| [`Hw_1/`](Hw_1) | Homework 1 | Telemetry reels: Express 5 + Mongoose 8 signatures (one per voter, in a transaction), scroll-snap feed with telemetry HUD and filters. [Docs](Hw_1/docs) | client 21 + server 16 |
| [`Hw_2/`](Hw_2) | Homework 2 | Evidence Copilot: three WebMCP tools on `document.modelContext`, consent dialog, `llms.txt`, injection boundaries. [Contract](Hw_2/docs/TASK_DECOMPOSITION.md) | client 34 + server 9 |
| [`Hw_3/`](Hw_3) | Homework 3 | Two-room real-time chat: Firebase Google sign-in and Bearer guard, private Pusher channels, MongoDB Change Streams, container-query drawer. [Run](Hw_3/docs/TASK_DECOMPOSITION.md) · [Deploy](Hw_3/docs/DEPLOY.md) · **[Live](https://two4520080-vuhoangan.onrender.com)** | client 15 + server 22 |

## Run `Ex_1`

```bash
# Client (React 19 + Vite 7)
cd Ex_1/client
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
npm test           # Vitest + Testing Library (jsdom)

# Server (Express 5 + Mongoose 8)
cd Ex_1/server
cp ../.env.example .env   # set MONGODB_URI (never commit .env)
npm install
npm start          # API on port 3005
npm test           # Vitest + Supertest + MongoMemoryServer
```

## Documents (`Ex_1/docs/`)

- `project-rules.md` — Mandatory rules (zero `<div>`/`<span>`, Split Context, zero-effect pagination, atomic `$inc`, leak-free WebSockets, modular Firebase v10+, WebMCP consent gates).
- `TASK_DECOMPOSITION.md` — WBS blocks and atomic commit plan with hashes.
- `PROMPT_LOG.md` — Batch log (dates only) and Lessons Learned.
- `AI_FAILURE_AUDIT.md` — Audited AI hallucinations/bugs, test proofs, fixes, and unverified boundaries.
