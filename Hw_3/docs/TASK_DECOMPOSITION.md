# TASK_DECOMPOSITION.md — Lab 5 · Homework 3: Multi-Room Real-Time Chat

Source: Lab 5 deck, slide 21 (specification) and slide 32 (code contract).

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

## Blocks

| # | Block | Done when |
| - | ----- | --------- |
| 1 | Token guard (`firebase-admin` modular), private channel signature | every protected route is `401` without a valid token |
| 2 | Message model and routes | author from token; a retry stores one message |
| 3 | Scoped change stream with retry and resume | publishes only the two rooms, in order, also after a break |
| 4 | Split Context + reducer, one client, room subscription | one socket across 20 messages and a room switch |
| 5 | Adaptive drawer | switches at 600 px of workspace width; Escape closes it |
| 6 | Real browser: two people, axe, Lighthouse | `npm run check:browser` all PASS, accessibility ≥ 95 |
| 7 | Deployment | **open: needs the accounts in DEPLOY.md** |

## Choices that differ from the deck

| Deck | Here | Why |
| ---- | ---- | --- |
| `import admin from 'firebase-admin'; admin.auth()` | `getAuth()` from `firebase-admin/auth` | audit #1 |
| public `room-{id}` channels | private channels with a signed subscription | audit #2 |
| `.chat-drawer[aria-expanded="true"]` | `aria-expanded` on the button, `data-open` on the drawer | audit #3 |
| `reconnectChangeStream(err)` (not defined) | retry, resume token, lost-history fallback | audit #4 |
| `disconnect()` when the room hook cleans up | one client per session | audit #5 |

## Commit plan

| # | Message | Paths |
| - | ------- | ----- |
| 1 | `feat(hw3): chat API with token guard and scoped change stream` | `Hw_3/server` |
| 2 | `feat(hw3): two-room chat with one WebSocket and container-query drawer` | `Hw_3/client` |
| 3 | `test(hw3): local stack and two-person browser check` | `Hw_3/local` |
| 4 | `docs(hw3): rules, contract, deploy guide, prompt log, failure audit` | `Hw_3/docs`, `README.md` |
