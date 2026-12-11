# PROMPT_LOG.md — Lab 5 · Homework 3

> AI assistant: Claude Code (VS Code extension). Dates only, no times.
> **How this log was made:** the student gave the Lab 5 deck and asked for the three homeworks with the same process as before. The prompts below were therefore written by the assistant, and the files were generated in **batches**, not one file per prompt. Each row is a batch that was really run, with what was measured.
> Task IDs are the block numbers of [TASK_DECOMPOSITION.md](TASK_DECOMPOSITION.md) (slides 21, 27 and 32). Result: **Accepted** = used as generated · **Modified** = changed after a check failed.

| # | Date | Task ID | Prompt | Result | Manual changes | Commit |
|---|------|---------|--------|--------|----------------|--------|
| 1 | 2026-12-11 | plan | Read slides 21, 27 and 32 and the Exercise 1 code. Plan Homework 3 with no demo account and no secret in source. | Accepted | Contract table, blocks and commit plan. | `ba73e24` |
| 2 | 2026-12-11 | 1–3 | Express 5 API.<br>Requirements:<br>- Firebase modular token guard, private channel signature.<br>- Author from the token; a retry stores one message.<br>- Change stream limited to the two rooms, with retry and resume. | Accepted | Not copied from the deck: `admin.auth()`, public channels (audit #1, #2). 21 server tests passed. | `804807c` |
| 3 | 2026-12-11 | 4–5 | React 19 client.<br>Requirements:<br>- Split Context and a pure reducer, one Pusher client per session.<br>- Drawer by `@container` at 600px with `aria-expanded` on the button. | Accepted | 15 client tests and `vite build` pass. | `e555825` |
| 4 | 2026-12-11 | 6 | A local stack (replica set, Firebase Auth emulator, Pusher double) and a check in Edge with two users, axe and Lighthouse. | Modified | The emulator popup was clicked before it was ready; the sign-in step now retries. All 28 checks pass, accessibility 100. | `5f1dbc7` |
| 5 | 2026-12-11 | tests | Break key behaviours on purpose, one at a time. | Modified | 14 of 15 caught; the token format check had no test (audit #8). Added one: 22 server tests. | `804807c` |
| 6 | 2026-12-11 | 7 | Run the deploy commands from a clean copy in production mode. | Modified | A busy port still printed "running"; fixed here and in Homeworks 1 and 2 (audit #7). | `804807c` |
| 7 | 2026-12-11 | 7 | Guide the student through Atlas, Firebase, Pusher and Render. | Modified | The first Render start failed while connecting to MongoDB Atlas; a later deploy started. Google sign-in needed the Render domain in Firebase, and the Pusher key pair was replaced. Live at https://two4520080-vuhoangan.onrender.com. | — |

---

## Lessons Learned

1. Check a package before copying its call: the deck's `admin.auth()` fails silently as a `401`.
2. A protected REST route says nothing about who can listen on the real-time channel.
3. Run the production start once before deploying; the first try found a fault the tests could not.
