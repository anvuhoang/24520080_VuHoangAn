# PROMPT_LOG.md — Lab 5 · Homework 1

Process: generate with AI, verify with engineering. One row per batch.

| Date | Prompt (summary) | Verified by |
| ---- | ---------------- | ----------- |
| 2026-12-11 | Read the Lab 5 deck (slides 19, 30) and the Exercise 1 code; plan Homework 1 as its own project | contract table in TASK_DECOMPOSITION.md |
| 2026-12-11 | Express 5 + Mongoose 8 API: unique signature index, `$inc`, `409`; no IP in the fingerprint; transaction | 16 server tests on an in-memory replica set |
| 2026-12-11 | React 19 reels feed: scroll-snap, IntersectionObserver, HUD, derived filters, AbortController | 21 client tests, production build |
| 2026-12-11 | Synthetic sample clips and a real-browser check with axe | `npm run check:browser` in Edge, all PASS |
| 2026-12-11 | Break key behaviours on purpose to test the tests | 6 of 6 caught after one test was rewritten |

## Lessons

- A mock can swallow the very failure a test is written for. Break the code once to see the test fail.
- "Idempotent" needs both a database constraint and a transaction; either one alone leaves a gap.
