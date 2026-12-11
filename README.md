# Lab 5 — Pure Reducer, Real-Time Streams & Agentic WebMCP (UIT)

**Student:** Vũ Hoàng An (24520080) · **Course:** Web programming, University of Information Technology, VNUHCM · **Branch:** `lab-5`

**Live demo (Homework 3, multi-room chat):** https://two4520080-vuhoangan.onrender.com — free hosting, the first visit after a pause takes up to a minute.

All case data, players, numbers and videos in this repository are course fiction. No claim is made about a real person.

## Contents

- [Where is what](#where-is-what)
- [Requirements](#requirements)
- [Exercise 1](#exercise-1--evidence--real-time-hub)
- [Homework 1](#homework-1--telemetry-reels)
- [Homework 2](#homework-2--agentic-webmcp-evidence-copilot)
- [Homework 3](#homework-3--multi-room-real-time-chat)
- [Documents](#documents)
- [Known limits](#known-limits)

## Where is what

| Folder | Scope | What it is | Tests |
| ------ | ----- | ---------- | ----- |
| [`Ex_1/`](Ex_1) | Exercises 0–3 & Sprints 1–3 | `#JusticeForHimassTanVuu` Evidence & Real-Time Hub | client 13 + server 7 |
| [`Hw_1/`](Hw_1) | Homework 1 | Telemetry reels with one signature per voter | client 21 + server 16 |
| [`Hw_2/`](Hw_2) | Homework 2 | Evidence copilot for people and browser agents (WebMCP) | client 34 + server 9 |
| [`Hw_3/`](Hw_3) | Homework 3 | Two-room real-time chat, [deployed](https://two4520080-vuhoangan.onrender.com) | client 15 + server 22 |

Each folder is a separate project with its own `client/`, `server/` and `docs/`.

## Requirements

- Node.js 22.12 or newer and npm.
- Microsoft Edge for the browser checks.
- Java 11 or newer for the local Firebase emulator (Homework 3 only).
- No database or account is needed for Homeworks 1–3 on a local machine. The first run downloads a temporary MongoDB.

All commands below start at the repository root.

---

## Exercise 1 — Evidence & Real-Time Hub

- Pure `useReducer` with split contexts (`AppStateContext`, `AppDispatchContext`).
- Pagination derived during render, CSS `@container` grid.
- 60 fps vertical reels (`IntersectionObserver`) and an atomic `$inc` endpoint (Express 5, Mongoose 8).
- Leak-free Pusher hook, MongoDB Change Streams, Firebase Bearer guard.
- WebMCP tools `searchEvidenceClips` and `sendSupportMessage` with consent, plus `/public/llms.txt`.

```bash
# client
cd Ex_1/client
npm install
npm run dev        # http://localhost:5173
npm test

# server (needs a MongoDB that is already running)
cd Ex_1/server
npm install
cp ../.env.example .env       # set MONGODB_URI; never commit .env
node --env-file=.env index.js # API on port 3005
npm test
```

## Homework 1 — Telemetry Reels

- Scroll-snap reels that play only the visible clip, with a recoil telemetry HUD.
- Filters by player and stage, derived while rendering.
- One signature per voter and reel: unique index plus a transaction; a second attempt is `409`.
- The voter fingerprint is an HMAC of a signed cookie and holds no IP address.

```bash
# terminal 1: API on http://localhost:3105 with a temporary replica set and sample data
cd Hw_1/server && npm install && npm run dev

# terminal 2: page on http://localhost:5173
cd Hw_1/client && npm install && npm run dev
```

Checks: `npm test` in `server/` and in `client/`; `npm run check:browser` in `client/` while both are running.

## Homework 2 — Agentic WebMCP Evidence Copilot

| Tool | Kind | Returns |
| ---- | ---- | ------- |
| `queryEvidenceTelemetry { reelId }` | read-only | fps, vertical recoil, sync offset, frame delta |
| `compareBanTimeline { reelId }` | read-only | recording, flag and ban times of the server log |
| `draftCommunityAppeal { reelId, statement, claimed? }` | changes the page | a draft, only after the visitor presses "Create draft" |

Chat text is treated as data, numbers in an appeal come from the server, and nothing is sent or published. Agents can read `/llms.txt`.

```bash
# terminal 1: API on http://localhost:3205
cd Hw_2/server && npm install && npm run dev

# terminal 2: page on http://localhost:5173
cd Hw_2/client && npm install && npm run dev
```

WebMCP is behind a browser flag: start Edge or Chrome with `--enable-features=WebMCP,WebMCPTesting`. Without it the page works the same, and the "Agent tool console" runs the three tools.

Checks: `npm test` in `server/` and in `client/`; `npm run check:browser` in `client/` while both are running.

## Homework 3 — Multi-Room Real-Time Chat

- Two rooms: Community Appeal Hub and Hen Ho Nhung Khong Yeu.
- Google sign-in; every read, write and channel subscription needs a verified Firebase ID token (`401` without it).
- Private Pusher channels fed only by MongoDB Change Streams.
- One WebSocket per page; switching rooms changes the subscription only.
- The room drawer follows the width of the workspace (`@container`, 600 px).

**Live:** https://two4520080-vuhoangan.onrender.com (Render, MongoDB Atlas, Firebase Auth, Pusher Channels).

Run it on this computer, without any account (Firebase emulator, a Pusher test double, temporary MongoDB):

```bash
cd Hw_3/server && npm install
cd ../client && npm install
cd ../local  && npm install
npm start                # http://localhost:3305
```

Checks: `npm test` in `server/` and in `client/`; stop `npm start`, then `npm run check:browser` in `local/` (two users, 20 messages, axe, Lighthouse).

To run with real accounts or to deploy, follow [Hw_3/docs/DEPLOY.md](Hw_3/docs/DEPLOY.md). The settings are listed in `server/.env.example` and `client/.env.example`; `.env` files are never committed.

---

## Documents

| Document | Content | Ex_1 | Hw_1 | Hw_2 | Hw_3 |
| -------- | ------- | ---- | ---- | ---- | ---- |
| `project-rules.md` | Rules for generated code | [open](Ex_1/docs/project-rules.md) | [open](Hw_1/docs/project-rules.md) | [open](Hw_2/docs/project-rules.md) | [open](Hw_3/docs/project-rules.md) |
| `TASK_DECOMPOSITION.md` | Blocks, contract and commit plan | [open](Ex_1/docs/TASK_DECOMPOSITION.md) | [open](Hw_1/docs/TASK_DECOMPOSITION.md) | [open](Hw_2/docs/TASK_DECOMPOSITION.md) | [open](Hw_3/docs/TASK_DECOMPOSITION.md) |
| `PROMPT_LOG.md` | Prompt batches and lessons | [open](Ex_1/docs/PROMPT_LOG.md) | [open](Hw_1/docs/PROMPT_LOG.md) | [open](Hw_2/docs/PROMPT_LOG.md) | [open](Hw_3/docs/PROMPT_LOG.md) |
| `AI_FAILURE_AUDIT.md` | Defects found, fixes and proofs | [open](Ex_1/docs/AI_FAILURE_AUDIT.md) | [open](Hw_1/docs/AI_FAILURE_AUDIT.md) | [open](Hw_2/docs/AI_FAILURE_AUDIT.md) | [open](Hw_3/docs/AI_FAILURE_AUDIT.md) |

Browser check results: [Hw_1](Hw_1/docs/BROWSER_VERIFICATION.md) · [Hw_2](Hw_2/docs/BROWSER_VERIFICATION.md) · [Hw_3](Hw_3/docs/BROWSER_VERIFICATION.md).

## Known limits

- The two-user check of Homework 3 runs against the local emulator and test double; the live service was checked more lightly (see [DEPLOY.md](Hw_3/docs/DEPLOY.md)).
- `npm audit` reports MongoDB driver advisories that are fixed only with Mongoose 9; the course asks for Mongoose 8.
- WebMCP is a draft standard and still changing.
- Tested in Microsoft Edge on Windows; no screen reader or physical phone was tried.
