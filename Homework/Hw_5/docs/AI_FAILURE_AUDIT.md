# AI_FAILURE_AUDIT.md — Lab 6 · Homework 5

> Each row is something that went wrong, found by running it. Nothing here comes from memory.

| # | Where | What the AI produced | How it was found | Fix |
| - | ----- | -------------------- | ---------------- | --- |
| A1 | Deck slide 31 (`audit_wcag_route`) | `page.accessibility.snapshot()`. That API was removed from Playwright 1.66; the deck code cannot run. | Read the installed type definitions, then probed the real output of `locator.ariaSnapshot()` (format: `- button`, `- img`, `- heading "X" [level=1]`). | The tool parses `ariaSnapshot()` text; the parser is tested against the real format. |
| A2 | Deck slide 31 | The tool opens any URL it is given. A model could point it at an internal address or at a site that redirects there (SSRF). | Reading the code against the question "what can the model make this open?". | Host allow-list (`localhost`, `127.0.0.1`, `[::1]`), no credentials in the URL, every sub-request or redirect to another host blocked with `context.route`. Covered in `mcp/tests/wcag.test.ts`. |
| A3 | First design of `propose_a11y_patch` | The tool took the replacement text from the model. Approval then covers text nobody can predict. | Design review against "a tool that writes without human approval" (forbidden by `AGENTS.md`). | The tool takes only `{file}`; the fix is computed by deterministic code, and the approver sees the resulting diff before the answer. |
| A4 | First fix rules | Turning every clickable `div` into a button would break `div`s with key handlers, spread props, block children, or inside a link. | Design review of the fixer; every skip case has a test in `mcp/tests/jsx.test.ts`. | Many skip conditions; unnamed buttons and images without alt are left for a person (a machine cannot invent the right name). |
| A5 | Atomic write | A write that only checked "no exception" could leave a file that no longer parses. | Design review; covered in `mcp/tests/patch.test.ts`. | The result is written only if it still parses and a re-audit shows the fixed rules gone; temp file + rename. |
| A6 | Approval across steps | After an approval the run resumes. A naive resume gives the model a fresh 15 steps each time. | A test with a model that never stops and a `maxSteps` of 4. | The budget is counted across approvals (test: exactly 4 calls). |
| A7 | Approval map | Gating only the tool named `propose_a11y_patch` lets a later tool through unguarded. | Test with an unannotated tool. | Anything not `readOnlyHint: true` needs approval, plus the named tool. |
| A8 | TypeScript | `exactOptionalPropertyTypes` rejected optional annotations passed as `undefined`; a JSX narrowing error in the fixer. | `tsc`. | Type guards and conditional spreads, no `any`. |

## What is still not proven

- No real model has driven the agent here; a scripted model proves the limits, not the judgement.
- The fixer handles the patterns in its tests. Other patterns are skipped, not guessed.
- The deck's claims about the `ToolLoopAgent` API were checked against the installed package, not against a live provider.

## Mutation check

Five one-line changes: step limit 15 → 150; approval map gating `readOnlyHint === false` instead of "not read-only"; credentials in a URL accepted; host allow-list removed; scheme check removed. Four were caught at once. **One survived: nothing tested the scheme check** (A9). With the scheme check gone, `file://localhost/etc/passwd` passes the host check (the host is `localhost`) and the browser would be asked to open a local file. Tests for `file:`, `ftp:` and `javascript:` on an allowed host were added; the mutant is now caught. The mcp suite has 102 tests (98 + 4), the agent suite 14.
