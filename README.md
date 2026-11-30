# Lab 5 — Pure Reducer, Real-Time Streams & Agentic WebMCP (UIT)

**Student:** Vũ Hoàng An (24520080) · **Course:** Web programming, University of Information Technology, VNUHCM · **Branch:** `lab-5`

## Where is what

| Folder | Scope | What it is | Tests |
| ------ | ----- | ---------- | ----- |
| [`Ex_1/`](Ex_1) | Exercises 0–3 & Sprints 1–3 | `#JusticeForHimassTanVuu` Evidence & Real-Time Hub: Pure `useReducer` + Split Context (`AppStateContext` / `AppDispatchContext`), zero-effect derived pagination + CSS `@container` grid, 60fps vertical reels (`IntersectionObserver`) + Express 5 / Mongoose 8 atomic `$inc`, leak-free Pusher WebSocket hook + MongoDB Change Streams + Firebase v10+ Bearer guard, and W3C WebMCP (`searchEvidenceClips`, `sendSupportMessage` with `requestUserInteraction`) + `/public/llms.txt`. | client 13 + server 7 (20 passed) |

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
