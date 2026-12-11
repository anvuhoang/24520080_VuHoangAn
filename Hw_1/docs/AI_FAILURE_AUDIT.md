# AI_FAILURE_AUDIT.md — Lab 5 · Homework 1

Defects found in the deck's code contract (slides 19 and 30) and in AI-generated code of this homework. "Proof" names the test or check that fails when the defect is put back.

## 1. "Exact-once" without a transaction (slide 30)

- **Pattern:** insert the `AppealSignature`, then `findByIdAndUpdate(... $inc)`; the slide calls this a guarantee of exact-once counting.
- **Bug:** two separate writes. If the process or the second write fails in between, a signature exists that was never counted, and every retry answers `409`.
- **Fix:** both writes in `session.withTransaction` (needs a replica set; Atlas is one).
- **Proof:** `server/tests/endorse.test.js` "keeps nothing when the signature cannot be written"; without the session on the `$inc`, the suite fails.

## 2. The IP address inside the voter fingerprint (slide 30)

- **Pattern:** `sha256(req.ip + req.user.uid)`.
- **Bug:** the same user on another network (mobile data, VPN) gets a new fingerprint and may vote again. The unique index then protects nothing.
- **Fix:** the fingerprint depends on the voter id only, keyed with a server secret (HMAC).
- **Proof:** `server/tests/voter.test.js` "does not depend on the address".
- **Limit that remains:** without sign-in, deleting the cookie gives a new identity. A rate limit per address (30 per minute) bounds a script; a real petition needs accounts.

## 3. A test that could not fail: unguarded `video.play()`

- **Context:** the generated test replaced `play` with a mock returning a rejected promise and checked only that the button still said "Play".
- **Bug:** Vitest's mock attaches its own handler to returned promises, so the test passed even with `.catch()` removed.
- **Fix:** the test checks that the component itself called `catch` on that promise.
- **Proof:** with `video.play()` unguarded the test now fails.

## 4. Several regions with the same name

- **Context:** every card rendered `<section aria-label="Recoil telemetry">`.
- **Bug:** four landmarks with one name; a screen-reader user cannot tell them apart. The jsdom tests passed.
- **Fix:** the clip title is part of the name.
- **Proof:** `npm run check:browser` reported `landmark-unique` at 375, 768 and 1440 px before the fix.

## 5. Vulnerable MongoDB driver pulled in by Mongoose 8

- **Pattern:** installing the deck's stack (`mongoose@8`) as it is.
- **Bug:** `npm audit` reports advisories in the driver, one of them a timeout that can return another user's reply.
- **Fix:** `overrides.mongodb = 6.22.0`, which fixes that one.
- **Open:** two driver advisories (SRV validation, OIDC) are only fixed in a major version that needs Mongoose 9.

## 6. Patterns avoided

- `video.play().then(setPlaying)` as the source of truth: the button now follows the video's `play` and `pause` events, so it is also right when the browser pauses the video itself.
- A copy of the filtered list kept in state and filled by `useEffect`: the list is derived while rendering.

## Not verified

- A deployed instance, MongoDB Atlas, and a real proxy in front of `TRUST_PROXY`.
- Real 60 fps footage and hardware decoding: the clips are synthetic 30 fps animations; the fps values are invented sample data, not measured from the video.
- Safari, Firefox, physical phones, and a screen reader.
