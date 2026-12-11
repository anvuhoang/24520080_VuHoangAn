# TASK_DECOMPOSITION.md — Lab 5 · Homework 3: Multi-Room Real-Time Chat (WBS)

> Goal: two chat rooms with Google sign-in, a Bearer guard, private channels fed by MongoDB Change Streams, one WebSocket per page and a drawer that follows the workspace width.
> Stack: React 19 · Vite 7 · Express 5 · Mongoose 8 · Firebase modular · Pusher · plain JSX. All work follows [project-rules.md](project-rules.md).
> Source: Lab 5 deck, slides 21 and 32. Prompt numbers are the rows of [PROMPT_LOG.md](PROMPT_LOG.md).

---

## Contract

| Request | Answer |
| ------- | ------ |
| `GET /healthz` | `200 { ok: true }` |
| `GET /api/rooms` | `200` the two rooms |
| `GET /api/rooms/{room}/messages` | Bearer · `200` latest 50, oldest first · `401` · `404` unknown room |
| `POST /api/rooms/{room}/messages` `{ text, clientId }` | Bearer · `201` message · `200` same `clientId` again · `400` · `401` · `404` · `429` |
| `POST /api/pusher/auth` `{ socket_id, channel_name }` | Bearer · `200 { auth }` · `400` · `401` · `403` unknown channel |
| Channel `private-room-{room}`, event `chat-message` | `{ _id, roomId, senderUid, senderName, clientId, text, createdAt }` |

Slide 32 files: `server/src/middleware/verifyFirebaseToken.js`, `client/src/styles/ChatWorkspace.css`.

## Run on this computer (no account needed)

Needs Node 22+ and Java 11+ (for the Firebase emulator). The first run downloads MongoDB and the emulator.

```bash
cd Hw_3/server && npm install
cd ../client && npm install
cd ../local  && npm install
npm start                # http://localhost:3305 — "Sign in with Google" offers emulator test accounts
npm run check:browser    # stop `npm start` first
```

With real accounts and for deployment: [DEPLOY.md](DEPLOY.md).

## Choices that differ from the deck

| Deck | Here | Why |
| ---- | ---- | --- |
| `import admin from 'firebase-admin'; admin.auth()` | `getAuth()` from `firebase-admin/auth` | audit #1 |
| public `room-{id}` channels | private channels with a signed subscription | audit #2 |
| `.chat-drawer[aria-expanded="true"]` | `aria-expanded` on the button, `data-open` on the drawer | audit #3 |
| `reconnectChangeStream(err)` (not defined) | retry, resume token, lost-history fallback | audit #4 |
| `disconnect()` when the room hook cleans up | one client per session | audit #5 |

**Live:** https://two4520080-vuhoangan.onrender.com — steps and checks in [DEPLOY.md](DEPLOY.md).

---

## Block 1 — Guarded API and change stream

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 1.1 | P2 | Token guard with `firebase-admin` modular and private channel signature | `server/src/middleware/verifyFirebaseToken.js`, `routes/realtimeAuth.js` |
| 1.2 | P2 | Message model and routes: author from the token, one message per `clientId` | `server/src/models/Message.js`, `routes/messages.js` |
| 1.3 | P2 | Change stream of the two rooms with retry and resume | `server/src/changeStream.js`, `app.js`, `index.js`, `config.js` |

---

## Block 2 — Two-room chat client

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 2.1 | P3 | Split Context and pure reducer | `client/src/state/` |
| 2.2 | P3 | One Pusher client per session; the room hook only subscribes | `client/src/hooks/useRealtimeClient.js`, `useRealtimeRoom.js` |
| 2.3 | P3 | Adaptive drawer, message list and composer | `client/src/components/`, `styles/ChatWorkspace.css` |

---

## Block 3 — Local stack, browser check and deployment

| ID | Prompt | Task | Output |
| -- | ------ | ---- | ------ |
| 3.1 | P4 | Replica set, Auth emulator, Pusher double and a two-user check | `local/stack.mjs`, `fake-pusher.mjs`, `check-browser.mjs` |
| 3.2 | P6 | Deploy commands tried in production mode | `docs/DEPLOY.md` |
| 3.3 | P7 | Live deployment on Render with Atlas, Firebase and Pusher | https://two4520080-vuhoangan.onrender.com |

---

## Block 4 — Automated Test Suite (Flat `tests/`)

| Scope | Test Files |
| ----- | ---------- |
| Client (`client/tests/`) | `App.test.jsx`, `units.test.js` |
| Server (`server/tests/`) | `api.test.js`, `changeStream.test.js` |

---

## Commit Plan

| Commit | Hash | Scope | Description |
| ------ | ---- | ----- | ----------- |
| 1 | `804807c` | `feat(hw3)` | chat API with token guard and scoped change stream |
| 2 | `e555825` | `feat(hw3)` | two-room chat with one WebSocket and container-query drawer |
| 3 | `5f1dbc7` | `test(hw3)` | local stack and two-person browser check |
| 4 | `ba73e24` | `docs(hw3)` | rules, contract, deploy guide, prompt log, failure audit |
