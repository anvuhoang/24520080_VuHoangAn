# PROMPT_LOG.md — Lab 5 · Homework 2

Process: generate with AI, verify with engineering. One row per batch.

| Date | Prompt (summary) | Verified by |
| ---- | ---------------- | ----------- |
| 2026-12-11 | Read the Lab 5 deck (slides 20, 31); look up the current WebMCP API before writing code | documentation, then the real object in Edge |
| 2026-12-11 | Express 5 read-only API with a 100/min limit | 9 server tests |
| 2026-12-11 | Three tools with Zod schemas, consent dialog, sanitizer, `llms.txt`, `robots.txt` | 34 client tests, production build |
| 2026-12-11 | Drive the tools through the browser's own WebMCP; axe at three widths | `npm run check:browser` all PASS |
| 2026-12-11 | Break key behaviours on purpose to test the tests | 8 of 9 caught; the ninth got a test, then caught |

## Lessons

- A deck about a draft standard ages fast. Check the real object in the browser before copying a call.
- A fake `modelContext` shows what the code does, not what the browser passes on to the agent.
