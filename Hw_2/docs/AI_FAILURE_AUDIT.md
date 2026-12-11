# AI_FAILURE_AUDIT.md — Lab 5 · Homework 2

> Defects in AI-generated code and in the code contracts of the Lab 5 deck (slides 20 and 31), audited against [project-rules.md](project-rules.md).
> Status: **Fixed** = caught during implementation/testing and resolved · **Avoided** = anti-pattern of the deck or of a model prevented upfront.
> Test suite: `client` (2 files, 34 tests) + `server` (1 file, 9 tests) = **3 files, 43 tests, 100% passing**.

---

## Failure #01: `navigator.modelContext` (slides 20, 31)

- **Bug**: the object moved to `document.modelContext`; the old name is deprecated since Chrome 150 and removed in 152. The deck's guard `'modelContext' in navigator` is false there, so no tool is registered and nothing reports it.
- **Engineering Fix (Commit `7f13867`)**: `document.modelContext ?? navigator.modelContext`, and test for `registerTool`.
- **Proof**: `npm run check:browser` "the browser lists the three tools".
- **Status**: Avoided & Verified.

---

## Failure #02: `unregisterTool()` (slide 20)

- **Bug**: removed from the API (Chrome 148; absent in Edge 158). Tools would stay registered after unmount, and a second mount would fail on the duplicate name.
- **Engineering Fix (Commit `7f13867`)**: `registerTool(tool, { signal })` and `controller.abort()`; the old call only where it still exists.
- **Proof**: `client/tests/App.test.jsx` "registers each tool once under StrictMode and removes them on unmount".
- **Status**: Avoided & Verified.

---

## Failure #03: Consent through `client.requestUserInteraction()` (slides 20, 31)

- **Bug**: neither the Chrome documentation nor the draft read for this homework describes it. A gate that calls a missing method either fails every time or, if guarded with `?.`, lets everything through.
- **Engineering Fix (Commit `7f13867`)**: the page asks with its own dialog, so consent does not depend on the browser or the agent.
- **Proof**: `client/tests/actions.test.js` and `App.test.jsx`; without the check, "stores nothing after \"no\"" fails.
- **Status**: Avoided & Verified.

---

## Failure #04: A package that does not exist (slide 31)

- **Bug**: `import { client } from '@webmcp/runtime'`. `npm view @webmcp/runtime` answers `404`. Besides a broken build, anyone could later publish that name.
- **Engineering Fix (Commit `7f13867`)**: no dependency.
- **Status**: Avoided.

---

## Failure #05: `readOnlyHint` outside `annotations` (slide 31)

- **Bug**: the hint is a member of `annotations`; at the top level it is ignored.
- **Engineering Fix (Commit `7f13867`)**: `annotations: { readOnlyHint: true }`; the write tool also sets `consequentialHint`.
- **Status**: Avoided.

---

## Failure #06: Trusting `verifiedData` from the agent (slide 31)

- **Bug**: the appeal is built from numbers the caller sends. A hijacked agent can present invented telemetry as verified.
- **Engineering Fix (Commit `7f13867`)**: the numbers come from the server; claimed values that differ are refused before any question.
- **Proof**: "refuses claimed numbers that differ from the record, before asking".
- **Status**: Avoided & Verified.

---

## Failure #07: Refusals that the agent could not read (own code)

- **Prompt / Context**: the first version threw `Error('Rate limit reached…')` from `execute`; the unit tests passed.
- **Bug**: in Edge the agent receives only `OperationError: Tool execution failed`. It cannot correct a bad argument and cannot tell "declined" from a crash.
- **Engineering Fix (Commit `7f13867`)**: a refusal is returned as `{ error }`; an aborted call still rejects.
- **Proof**: `npm run check:browser` "a bad argument is refused and the agent is told why". Found only in a real browser.
- **Status**: Fixed.

---

## Failure #08: An untested abort path (own tests)

- **Prompt / Context**: the code closes the dialog when the call is aborted; all tests passed.
- **Bug**: removing that listener broke no test.
- **Engineering Fix (Commit `7f13867`)**: a test that aborts while the question is open.
- **Proof**: "closes the question when the agent aborts the call, and stores nothing".
- **Status**: Fixed.

---

## What Was Not Verified

- The injection patterns catch known phrasings only. The protection is that no text changes anything without the visitor's click.
- The checks call the tools directly; no language-model agent was connected.
- The rate limits are per process and per page. There is no sign-in, and drafts are lost on reload.
