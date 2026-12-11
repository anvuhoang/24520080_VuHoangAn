# PROMPT_LOG.md — Lab 5 · Homework 2

> AI assistant: Claude Code (VS Code extension). Dates only, no times.
> **How this log was made:** the student gave the Lab 5 deck and asked for the three homeworks with the same process as before. The prompts below were therefore written by the assistant, and the files were generated in **batches**, not one file per prompt. Each row is a batch that was really run, with what was measured.
> Task IDs are the block numbers of [TASK_DECOMPOSITION.md](TASK_DECOMPOSITION.md) (slides 20 and 31). Result: **Accepted** = used as generated · **Modified** = changed after a check failed.

| # | Date | Task ID | Prompt | Result | Manual changes | Commit |
|---|------|---------|--------|--------|----------------|--------|
| 1 | 2026-12-11 | plan | Read slides 20 and 31 and look up the current WebMCP API before writing code. | Accepted | The deck's calls are out of date (audit #1–#3); the choices are listed in TASK_DECOMPOSITION.md. | `22635be` |
| 2 | 2026-12-11 | 1 | Express 5 read-only API.<br>Requirements:<br>- Reels, telemetry, ban log, chat; no route that changes anything.<br>- 100 requests per minute and address. | Accepted | 9 server tests pass. | `aad5a7d` |
| 3 | 2026-12-11 | 2–5 | Three WebMCP tools with one Zod schema each, teardown by `AbortController`, a consent dialog, a sanitizer, `llms.txt` and `robots.txt`.<br>Done when:<br>- Nothing is stored without the visitor's click. | Accepted | Client tests and `vite build` pass. A `<div>` in a definition list was removed later. | `7f13867` |
| 4 | 2026-12-11 | 6 | Drive the tools through Edge's own `document.modelContext` the way an agent does. | Modified | A thrown error reached the agent only as "Tool execution failed"; refusals are now returned as `{ error }` (audit #7). All checks pass. | `7f13867` |
| 5 | 2026-12-11 | tests | Break key behaviours on purpose, one at a time. | Modified | 8 of 9 caught; the abort of an open question had no test (audit #8). Added one. 34 client tests pass. | `7f13867` |

---

## Lessons Learned

1. A deck about a draft standard ages fast. Check the real object in the browser before copying a call.
2. A fake `modelContext` shows what the code does, not what the browser passes on to the agent.
3. The consent gate belongs to the page: it must not depend on a method the agent or browser may not have.
