# project-rules.md — Lab 6 · Homework 6

- Real-time: one `EventSource`, closed in the effect's cleanup; a message that does not match the shared schema is ignored.
- Derived data (streak, gap) is computed while rendering from the matches; no copy in state, no effect.
- Rules live once in `contracts` (`losingStreak`, `relegationGap`, `applyResult`); the API and the web call the same functions.
- Every boundary parsed with Zod: request bodies, API answers, stream messages, environment.
- Recording a result needs a Bearer token compared in constant time; without `ADMIN_TOKEN` the endpoint is off (503), never open.
- Error handler: one; no stack trace or library message to the client.
- Sentry: `@sentry/react`, `browserTracingIntegration()`, `tracePropagationTargets`, LCP/INP/CLS with `setMeasurement`; no-op without a DSN; `sendDefaultPii: false`.
- Accessibility: semantic HTML, every control named, `useId`, errors in `aria-describedby`, polite live regions for the two numbers, targets at least 44 px, Lighthouse accessibility at least 95.
- No secret in source or in a `VITE_` variable; no `.env` committed; no `herokuapp.com`; no disabled test or lint rule.
