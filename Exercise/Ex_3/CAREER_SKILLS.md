# Exercise 3.2 — Web developer skills in 2026, mapped to this exercise

The deck lists six skills that still set a developer apart and cites figures from Stanford, Stack Overflow, GitHub Octoverse and others. **Those figures were not checked here**; they are the deck's claims. What can be checked is where this repository shows each skill, and where it does not.

| Skill (deck) | Shown in this exercise | Not shown |
| ------------ | ---------------------- | --------- |
| 1. Strict typing and runtime schemas | TypeScript strict in every package; one set of Zod schemas in `shared/contracts` used by the browser, the API and the tests; every answer and event is parsed before use. | — |
| 2. Modern component architecture | React 19 function components, derived state, effects that clean up, native `<dialog>` and `<form>`. | Next.js and server components. |
| 3. Backend and security | Firebase ID token guard, signed direct upload with type and size bound into the signature, magic-byte check, one CORS origin, an error handler that leaks nothing. | PostgreSQL, OAuth 2.1 flows of our own, rate limiting. |
| 4. CI/CD and observability | GitHub Actions with type check, lint, Vitest, the MCP self-audit and Playwright. | Error tracing (Sentry or OpenTelemetry); that is Homework 3. |
| 5. AI verification discipline | [`AI_FAILURE_AUDIT.md`](../docs/AI_FAILURE_AUDIT.md): each failure with the proof that it happened and the test that keeps it fixed; the source was broken on purpose to see that the tests notice. | — |
| 6. MCP tooling and accessibility | An MCP server with two typed tools, a bounded agent with human approval for writes, semantic controls, axe-core in Playwright, a Playwright MCP snapshot. | A test with a screen reader; a full WCAG 2.2 AA review by a person. |

## What was learned doing it

- A generated line can be right for the library of two years ago. The AWS SDK changed a default in 2025 and the presigned URL silently carried a checksum of an empty body; only reading the URL showed it.
- A test double decides what a test can prove. The first fake storage accepted any size and any type, so it would have passed a broken signature.
- A gate is only as good as what it was shown to catch. Each scanner rule has a planted defect in its tests, and a false positive found on the real code became a test too.
