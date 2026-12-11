# PROMPT_LOG.md — Lab 5 · Homework 1

> AI assistant: Claude Code (VS Code extension). Dates only, no times.
> **How this log was made:** the student gave the Lab 5 deck and asked for the three homeworks with the same process as before. The prompts below were therefore written by the assistant, and the files were generated in **batches**, not one file per prompt. Each row is a batch that was really run, with what was measured.
> Task IDs are the block numbers of [TASK_DECOMPOSITION.md](TASK_DECOMPOSITION.md) (slides 19 and 30). Result: **Accepted** = used as generated · **Modified** = changed after a check failed.

| # | Date | Task ID | Prompt | Result | Manual changes | Commit |
|---|------|---------|--------|--------|----------------|--------|
| 1 | 2026-12-11 | plan | Read slides 19 and 30 and the Exercise 1 code. Plan Homework 1 as its own project that changes nothing in `Ex_1`. | Accepted | Contract table, blocks and commit plan. | `4c71030` |
| 2 | 2026-12-11 | 1–3 | Express 5 + Mongoose 8 API.<br>Requirements:<br>- Unique index `{ reelId, voterHash }`, atomic `$inc`, `409` on a second signature.<br>- No IP address in the fingerprint.<br>Done when:<br>- Concurrent requests of one voter count once. | Modified | The deck inserts and increments without a transaction; both now run in one (audit #1). MongoDB driver pinned after `npm audit` (audit #5). 16 server tests pass on an in-memory replica set. | `4670a2b` |
| 3 | 2026-12-11 | 4–6 | React 19 reels feed.<br>Requirements:<br>- Scroll-snap `100dvh`, IntersectionObserver `0.75`, guarded `play()`.<br>- Telemetry HUD, filters derived during render, `AbortController`. | Modified | The double-click test passed for the wrong reason until the mock held its promise. The unguarded-`play()` test could not fail and was rewritten (audit #3). 21 client tests and `vite build` pass. | `9566193` |
| 4 | 2026-12-11 | 7 | Check the running app in Microsoft Edge: axe, three widths, playback, signing. | Modified | axe found four regions with one name; the reel title is now part of the name (audit #4). All checks pass. | `9566193` |
| 5 | 2026-12-11 | tests | Break key behaviours on purpose, one at a time, to test the tests. | Modified | 6 of 6 caught after the rewrite of row 3. | `4c71030` |

---

## Lessons Learned

1. A mock can swallow the very failure a test is written for. Break the code once to see the test fail.
2. "Idempotent" needs both a database constraint and a transaction; either one alone leaves a gap.
3. jsdom does not see what a screen-reader user hears; run axe on the real page.
