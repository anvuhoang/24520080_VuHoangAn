# AI_FAILURE_AUDIT.md — Lab 5 · Homework 3

> Defects in AI-generated code and in the code contracts of the Lab 5 deck (slides 21, 27 and 32), audited against [project-rules.md](project-rules.md).
> Status: **Fixed** = caught during implementation/testing and resolved · **Avoided** = anti-pattern of the deck or of a model prevented upfront.
> Test suite: `client` (2 files, 15 tests) + `server` (2 files, 22 tests) = **4 files, 37 tests, 100% passing**.

---

## Failure #01: `admin.auth()` no longer exists (slide 32)

- **Pattern**: `import admin from 'firebase-admin'; await admin.auth().verifyIdToken(token)`.
- **Bug**: with `firebase-admin` 14 the default import has no `auth` (it prints `undefined`). The call throws, the `catch` answers `401`, and every signed-in user is locked out with no hint why.
- **Engineering Fix (Commit `804807c`)**: `getAuth(app).verifyIdToken(token)` from `firebase-admin/auth`.
- **Proof**: the browser check signs in and posts; `no token and a bad token are 401`.
- **Status**: Avoided & Verified.

---

## Failure #02: A guarded API next to public channels (slides 27, 32)

- **Pattern**: `pusher.trigger('room-<id>', …)` on a public channel.
- **Bug**: the Pusher key is in the page. Anyone can subscribe and read every message without signing in, while the `401` on the REST routes looks safe.
- **Engineering Fix (Commit `804807c`)**: `private-room-<id>`; `POST /api/pusher/auth` signs only after the token is verified.
- **Proof**: "signs only the two room channels"; the local double rejects a subscription with a bad signature.
- **Status**: Avoided & Verified.

---

## Failure #03: A drawer that never opens (slide 32)

- **Pattern**: CSS `.chat-drawer[aria-expanded="true"]`, while the same slide says the state is the button's attribute.
- **Bug**: following that sentence, the drawer never gets the attribute, so on narrow screens it stays hidden. Moving the attribute to the drawer instead leaves the button silent for screen readers.
- **Engineering Fix (Commit `e555825`)**: `aria-expanded` + `aria-controls` on the button; the drawer mirrors it with `data-open`.
- **Proof**: `npm run check:browser` "the toggle opens it and says so".
- **Status**: Avoided & Verified.

---

## Failure #04: Change stream recovery that is only a name (slide 27)

- **Pattern**: `changeStream.on('error', (err) => reconnectChangeStream(err))`, without the function. Exercise 1 only forwards the error to a callback.
- **Bug**: after one network error no message is delivered again. A failed `pusher.trigger` inside the listener is an unhandled rejection.
- **Engineering Fix (Commit `804807c`)**: publish retried; the stream reopens with `resumeAfter`; a resume point that left the oplog is dropped.
- **Proof**: "retries a failed publish and keeps the order", "reopens a broken stream and delivers what was written in between, once".
- **Status**: Avoided & Verified.

---

## Failure #05: A new WebSocket on every room switch (rule 7.1, slide 27 pattern)

- **Pattern**: the room hook creates the client and calls `disconnect()` in its cleanup.
- **Bug**: against slide 21's "exactly 1 WebSocket".
- **Engineering Fix (Commit `e555825`)**: one client per session; the room hook only subscribes and unsubscribes.
- **Proof**: "stays the same one across 20 messages and a room switch"; in Edge "exactly 1 WebSocket in each page".
- **Status**: Avoided & Verified.

---

## Failure #06: Emulator tokens in production (own code)

- **Bug**: with `FIREBASE_AUTH_EMULATOR_HOST` set, the Admin SDK accepts unsigned tokens. A copied local `.env` would let anyone sign in as anyone.
- **Engineering Fix (Commit `804807c`)**: the server does not start when it is set and `NODE_ENV=production`.
- **Proof**: "refuses the unsigned-token emulator in production".
- **Status**: Avoided & Verified.

---

## Failure #07: "Server running" with no server (own code)

- **Prompt / Context**: `app.listen(PORT, () => console.log(…))`; in a production trial the port was taken.
- **Bug**: Express 5 passes the `listen` error to that callback, which ignored it. The process printed "running", served nothing and stayed alive, so a host would not restart it.
- **Engineering Fix (Commit `804807c`)**: the callback throws the error (also applied to Homeworks 1 and 2).
- **Proof**: starting on a busy port exits with `EADDRINUSE`.
- **Status**: Fixed.

---

## Failure #08: A guard line no test could see (own tests)

- **Bug**: removing the token format check left all tests green, because the fake verifier rejected the same inputs.
- **Engineering Fix (Commit `804807c`)**: "hands only something shaped like a token to the verifier".
- **Status**: Fixed.

---

## What Was Not Verified

- **On the live service** only `healthz`, the `401`, the Google popup and the signed-out page were checked by script. Chat with real accounts was tried by hand by the student; the two-user check (20 messages, one WebSocket, signed-in Lighthouse) ran only against the local stack with the Firebase emulator and the Pusher double.
- `npm audit` (server): two MongoDB driver advisories (SRV validation, OIDC) are fixed only in driver 7.8+, which needs Mongoose 9; the deck asks for Mongoose 8. The app does not use OIDC. SRV matters for Atlas `mongodb+srv` addresses if DNS is attacked.
- `local/` has advisories inside `firebase-tools`; it is not deployed.
- One server instance; rate limit in memory; history is the latest 50 messages; no editing or moderation.
- No screen reader and no phone was tried.
