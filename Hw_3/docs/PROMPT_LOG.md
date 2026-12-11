# PROMPT_LOG.md — Lab 5 · Homework 3

Process: generate with AI, verify with engineering. One row per batch.

| Date | Prompt (summary) | Verified by |
| ---- | ---------------- | ----------- |
| 2026-12-11 | Read the Lab 5 deck (slides 21, 27, 32) and the Exercise 1 code; plan Homework 3 | contract table in TASK_DECOMPOSITION.md |
| 2026-12-11 | Express 5 API: modular token guard, private channel signature, messages, scoped change stream | 22 server tests on an in-memory replica set |
| 2026-12-11 | React 19 client: Split Context, one Pusher client, container-query drawer | 15 client tests, production build |
| 2026-12-11 | Local stack and a two-person check in Edge with axe and Lighthouse | `npm run check:browser` all PASS |
| 2026-12-11 | Break key behaviours on purpose to test the tests | 14 of 15 caught; the fifteenth got a test, then caught |
| 2026-12-11 | Run the deploy commands from a clean copy in production mode | page and API answer; busy-port bug found and fixed |

## Lessons

- Check a package before copying its call: the deck's `admin.auth()` fails silently as a `401`.
- A protected REST route says nothing about who can listen on the real-time channel.
- Run the production start once before deploying; the first try found a fault the tests could not.
