# AI_FAILURE_AUDIT.md — Lab 5 · Exercise 1

> Defects in AI-generated code and legacy Lab 5 slide/doc patterns, audited against [project-rules.md](project-rules.md) and the Lab 5 deck (slides 4, 25–29).
> Status: **Fixed** = caught during implementation/testing and resolved · **Avoided** = legacy/hallucinated anti-pattern prevented upfront.
> Test suite: `client` (9 files, 13 tests) + `server` (3 files, 7 tests) = **12 files, 20 tests, 100% passing**.

---

## Failure #01: Reactive WebSocket Loop (`[messages]` inside `useEffect` deps)

- **Pattern (Slide 16 / Slide 29 #01)**: LLMs commonly place the `messages` state array inside the `useEffect` dependency list of `useRealtimeRoom`.
- **Bug**: Every incoming message triggers `setMessages` / `dispatch`, causing `useEffect` cleanup (`disconnect()`) and a brand-new Pusher WebSocket handshake on every single chat frame.
- **Proof (`client/tests/useRealtimeRoom.test.jsx`)**: Tested sending 25 messages into `useRealtimeRoom` — `createClient` was called **exactly 1 time** and `disconnect()` was **0 times** until room switch or unmount.
- **Engineering Fix (Commit `7287c75`)**: Restricted dependency array strictly to `[roomId, dispatch, createClient]` with full teardown (`channel.unbind_all()`, `client.unsubscribe()`, `client.disconnect()`).
- **Status**: Avoided & Verified.

---

## Failure #02: Deprecated Firebase v8 Namespaced SDK & Hardcoded Client Keys

- **Pattern (Slide 27 / Slide 29 #02)**: Generative models emit `firebase.initializeApp(...)` and `firebase.auth().currentUser` or hardcode Pusher/Firebase keys directly in source.
- **Bug**: Firebase v10+ removed the v8 namespaced global methods; hardcoded credentials leak secrets to Git (-20 pts penalty).
- **Engineering Fix (Commit `7287c75`)**: Implemented `client/src/lib/firebase.js` using modular tree-shakable `initializeApp`, `getAuth`, `GoogleAuthProvider`, `signInWithPopup` sourced exclusively from `import.meta.env.VITE_*`, with `.env.example` documented and `.env` gitignored.
- **Status**: Avoided.

---

## Failure #03: Mongoose 5 Callbacks & Read-Modify-Write Race Condition

- **Pattern (Slide 11–12 / Slide 29 #03)**: AI emits `Reel.findById(id, (err, doc) => ...)` or `{ useNewUrlParser: true, useUnifiedTopology: true }` and increments counters via `doc.endorsements++ ; await doc.save()`.
- **Bug**: Mongoose 8 removed callbacks and deprecated connection flags (throwing runtime errors). Non-atomic read-modify-write loses updates under concurrent clicks.
- **Proof (`server/tests/reels.test.js`)**: 10 concurrent `Promise.all` `PATCH /api/v2/reels/:id/endorse` requests against `MongoMemoryServer` produced exact `endorsements === 10` with zero lost updates.
- **Engineering Fix (Commit `5fbe0c8`)**: Used `EvidenceReel.findByIdAndUpdate(id, { $inc: { endorsements: 1 } }, { new: true, runValidators: true })` in Express 5 async handler.
- **Status**: Avoided & Verified.

---

## Failure #04: Dead UI Packages (`react-ticker`, MUI v4, `styled-components`)

- **Pattern (Slide 29 #04)**: LLMs suggest installing `react-ticker`, `@material-ui/core`, or `styled-components`.
- **Bug**: `react-ticker` and MUI v4 are EOL and fail React 19 peer dependencies.
- **Engineering Fix (Commit `5fbe0c8`)**: Built GPU-accelerated `@keyframes marquee` with `translate3d()` and `@media (prefers-reduced-motion: reduce)` in pure CSS Modules (`Reels.module.css`).
- **Status**: Avoided.

---

## Failure #05: Unguarded Autonomous WebMCP Mutation

- **Pattern (Slide 29 #05)**: Registering `navigator.modelContext.registerTool` for a mutating action (`sendSupportMessage`) that executes `POST` immediately without human confirmation.
- **Bug**: Prompt injection in chat streams can trick a browser AI agent into silently spamming public rooms.
- **Proof (`client/tests/webMcpHooks.test.jsx`)**: Denied `requestUserInteraction` throws `'Action canceled by user'` and leaves `onSend` uncalled (`0` calls); approved interaction executes `onSend` (`1` call).
- **Engineering Fix (Commit `ad5b0d4`)**: Enforced `await requester.requestUserInteraction({ type: 'confirm', reason: ... })` prior to mutation and `unregisterTool()` on unmount.
- **Status**: Avoided & Verified.

---

## Failure #06: Async `video.play()` Promise State Update & Empty `src=""` Warning

- **Prompt / Context**: `ReelCard.jsx` & `ReelCard.test.jsx` (Sprint 2).
- **Bug**: First test run failed (`aria-pressed` remained `"false"`) because `video.play().then(() => setIsPlaying(true))` commits asynchronously after a single `Promise.resolve()` microtask; also passing `src=""` to `<video>` triggered a React DOM network warning.
- **Engineering Fix (Commit `5f0223b`)**: Updated `<video src={videoUrl || undefined} />` and waited for React's async commit via `waitFor(...)` in `ReelCard.test.jsx`.
- **Status**: Fixed.

---

## What Was Not Verified

- **Live External Cloud Services**: Tests ran against `MongoMemoryServer` (in-memory `mongod`) and mocked Pusher/Firebase modules rather than live MongoDB Atlas, Pusher Cloud, or Firebase OAuth popups.
- **Screen Readers & Hardware Video Decoders**: Only Vitest/jsdom DOM & ARIA assertions were executed; real NVDA/VoiceOver screen readers and hardware 60fps MP4 decoding in Chrome were not tested.
