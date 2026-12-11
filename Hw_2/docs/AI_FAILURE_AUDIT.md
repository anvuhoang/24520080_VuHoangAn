# AI_FAILURE_AUDIT.md — Lab 5 · Homework 2

Defects found in the deck's code contract (slide 31) and in AI-generated code of this homework. API facts were read from the Chrome documentation and the WebMCP draft, and checked in Microsoft Edge 158 with the WebMCP flag, on 2026-12-11. The API is still changing.

## 1. `navigator.modelContext` (slides 20, 31)

- **Bug:** the object moved to `document.modelContext`; the old name is deprecated since Chrome 150 and removed in 152. The deck's guard `'modelContext' in navigator` is false there, so no tool is registered and nothing reports it.
- **Fix:** `document.modelContext ?? navigator.modelContext`, and test for `registerTool`.
- **Proof:** `npm run check:browser` "the browser lists the three tools".

## 2. `unregisterTool()` (slide 20)

- **Bug:** removed from the API (Chrome 148; absent in Edge 158). Tools would stay registered after unmount, and a second mount would fail on the duplicate name.
- **Fix:** `registerTool(tool, { signal })` and `controller.abort()`; the old call only where it still exists.
- **Proof:** `client/tests/App.test.jsx` "registers each tool once under StrictMode and removes them on unmount".

## 3. Consent through `client.requestUserInteraction()` (slides 20, 31)

- **Bug:** neither the Chrome documentation nor the draft read for this homework describes it. A gate that calls a missing method either fails every time or, if guarded with `?.`, lets everything through.
- **Fix:** the page asks with its own dialog, so consent does not depend on the browser or the agent.
- **Proof:** `client/tests/actions.test.js` and `App.test.jsx`; without the check, "stores nothing after \"no\"" fails.

## 4. A package that does not exist (slide 31)

- **Bug:** `import { client } from '@webmcp/runtime'`. `npm view @webmcp/runtime` answers `404`. Besides a broken build, anyone could later publish that name.
- **Fix:** no dependency.

## 5. `readOnlyHint` outside `annotations` (slide 31)

- **Bug:** the hint is a member of `annotations`; at the top level it is ignored.
- **Fix:** `annotations: { readOnlyHint: true }`; the write tool also sets `consequentialHint`.

## 6. Trusting `verifiedData` from the agent (slide 31)

- **Bug:** the appeal is built from numbers the caller sends. A hijacked agent can present invented telemetry as verified.
- **Fix:** the numbers come from the server; claimed values that differ are refused before any question.
- **Proof:** "refuses claimed numbers that differ from the record, before asking".

## 7. Refusals that the agent could not read (own code)

- **Context:** the first version threw `Error('Rate limit reached…')` from `execute`; the unit tests passed.
- **Bug:** in Edge the agent receives only `OperationError: Tool execution failed`. It cannot correct a bad argument and cannot tell "declined" from a crash.
- **Fix:** a refusal is returned as `{ error }`; an aborted call still rejects.
- **Proof:** `npm run check:browser` "a bad argument is refused and the agent is told why". Found only in a real browser.

## 8. An untested abort path (own tests)

- **Context:** the code closes the dialog when the call is aborted; all tests passed.
- **Bug:** removing that listener broke no test.
- **Fix:** a test that aborts while the question is open.
- **Proof:** "closes the question when the agent aborts the call, and stores nothing".

## Not covered

- The injection patterns catch known phrasings only. The protection is that no text changes anything without the visitor's click.
- The checks call the tools directly; no language-model agent was connected.
- The rate limits are per process and per page. There is no sign-in, and drafts are lost on reload.
