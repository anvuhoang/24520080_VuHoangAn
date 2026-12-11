# AI_FAILURE_AUDIT.md — Lab 5 · Homework 1

> Defects in AI-generated code and in the code contracts of the Lab 5 deck (slides 19 and 30), audited against [project-rules.md](project-rules.md).
> Status: **Fixed** = caught during implementation/testing and resolved · **Avoided** = anti-pattern of the deck or of a model prevented upfront.
> Test suite: `client` (3 files, 21 tests) + `server` (2 files, 16 tests) = **5 files, 37 tests, 100% passing**.

---

## Failure #01: "Exact-once" without a transaction (slide 30)

- **Pattern**: insert the `AppealSignature`, then `findByIdAndUpdate(... $inc)`; the slide calls this a guarantee of exact-once counting.
- **Bug**: two separate writes. If the process or the second write fails in between, a signature exists that was never counted, and every retry answers `409`.
- **Engineering Fix (Commit `4670a2b`)**: both writes in `session.withTransaction` (needs a replica set; Atlas is one).
- **Proof**: `server/tests/endorse.test.js` "keeps nothing when the signature cannot be written"; without the session on the `$inc`, the suite fails.
- **Status**: Avoided & Verified.

---

## Failure #02: The IP address inside the voter fingerprint (slide 30)

- **Pattern**: `sha256(req.ip + req.user.uid)`.
- **Bug**: the same user on another network (mobile data, VPN) gets a new fingerprint and may vote again. The unique index then protects nothing.
- **Engineering Fix (Commit `4670a2b`)**: the fingerprint depends on the voter id only, keyed with a server secret (HMAC).
- **Proof**: `server/tests/voter.test.js` "does not depend on the address".
- **Limit that remains**: without sign-in, deleting the cookie gives a new identity. A rate limit per address (30 per minute) bounds a script; a real petition needs accounts.
- **Status**: Avoided & Verified.

---

## Failure #03: A test that could not fail: unguarded `video.play()`

- **Prompt / Context**: the generated test replaced `play` with a mock returning a rejected promise and checked only that the button still said "Play".
- **Bug**: Vitest's mock attaches its own handler to returned promises, so the test passed even with `.catch()` removed.
- **Engineering Fix (Commit `9566193`)**: the test checks that the component itself called `catch` on that promise.
- **Proof**: with `video.play()` unguarded the test now fails.
- **Status**: Fixed.

---

## Failure #04: Several regions with the same name

- **Prompt / Context**: every card rendered `<section aria-label="Recoil telemetry">`.
- **Bug**: four landmarks with one name; a screen-reader user cannot tell them apart. The jsdom tests passed.
- **Engineering Fix (Commit `9566193`)**: the clip title is part of the name.
- **Proof**: `npm run check:browser` reported `landmark-unique` at 375, 768 and 1440 px before the fix.
- **Status**: Fixed.

---

## Failure #05: Vulnerable MongoDB driver pulled in by Mongoose 8

- **Pattern**: installing the deck's stack (`mongoose@8`) as it is.
- **Bug**: `npm audit` reports advisories in the driver, one of them a timeout that can return another user's reply.
- **Engineering Fix (Commit `4670a2b`)**: `overrides.mongodb = 6.22.0`, which fixes that one.
- **Still open**: two driver advisories (SRV validation, OIDC) are only fixed in a major version that needs Mongoose 9.
- **Status**: Partly fixed (two advisories open).

---

## Failure #06: Playback state copied by hand and filtered lists kept in state

- **Pattern**: `video.play().then(setPlaying)` as the source of truth: the button now follows the video's `play` and `pause` events, so it is also right when the browser pauses the video itself.
- **Pattern**: A copy of the filtered list kept in state and filled by `useEffect`: the list is derived while rendering.
- **Engineering Fix (Commit `9566193`)**: written the other way from the start.
- **Status**: Avoided.

---

## What Was Not Verified

- A deployed instance, MongoDB Atlas, and a real proxy in front of `TRUST_PROXY`.
- Real 60 fps footage and hardware decoding: the clips are synthetic 30 fps animations; the fps values are invented sample data, not measured from the video.
- Safari, Firefox, physical phones, and a screen reader.
