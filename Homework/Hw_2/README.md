# Lab 6 · Homework 2 — web-dev MCP server and a bounded QA agent

Written for: the lecturer marking Homework 2, and anyone who wants to run it.

Three typed tools in one MCP server (SDK v2, stdio), and an agent that may use them, with a hard step limit and a human decision before anything is written.

| Tool | `readOnlyHint` | What it does |
| ---- | -------------- | ------------ |
| `scan_env_secrets` | `true` | Finds hard-coded keys, `.env` files git would commit, and dead Heroku URLs. Secret values are never returned. |
| `audit_wcag_route` | `true` | Opens a page of a **local** app in headless Chrome and reads its accessibility tree (`locator.ariaSnapshot()`): unnamed buttons/links/fields, images without `alt`, heading order, title, language. |
| `propose_a11y_patch` | **`false`** | Rewrites clickable `div`/`span`/`a` into `<button type="button">` in one file. Takes only `{file}`; the model supplies no text. |

## Run it (inside `Homework/Hw_2/`)

```bash
npm ci
npm run verify        # typecheck, lint, tests, self-audit
npm run audit         # the server talks to itself over stdio: 3 tools, annotations, no secrets
```

The audit of a page needs Chrome: `AUDIT_BROWSER_CHANNEL=chrome` uses the installed one; otherwise `npx playwright install chromium`.

Real agent run (needs a model key, never committed):

```bash
export AI_GATEWAY_API_KEY=...       # your own, in your shell or an untracked .env
export AGENT_MODEL=<provider/model>
node scripts/run-agent.ts <project folder> [page URL]
```

The terminal shows the diff and asks `y/N` before `propose_a11y_patch` writes.

## What keeps it safe

- **Step limit:** `MAX_STEPS = 15`, `stopWhen: isStepCount(15)`. The count continues across approval pauses, so approving again and again cannot extend a run (tested with a model that never stops).
- **Approval:** `toolApproval` is built from the tools' own annotations: every tool that is not `readOnlyHint: true` needs `user-approval`, and `propose_a11y_patch` is named explicitly. A tool added later without annotations is gated, not free. The approver is shown a unified diff of what the call would write; the file is untouched until the answer.
- **The mutating tool is narrow:** one file inside the root; only clickable `div`/`span`/`a` become buttons; anything with key handlers, spread props, no name, block children, or inside another interactive element is skipped for a person. The result is written (temp file + rename) only if it still parses and a re-audit shows the fixed rules gone.
- **The page auditor is not a fetch tool:** only `localhost`, `127.0.0.1`, `[::1]` (plus `AUDIT_ALLOWED_HOSTS`); no credentials in the URL; every sub-request or redirect to another host is blocked.
- **stdio discipline:** only JSON-RPC on stdout, logs on stderr (tested). Streamable HTTP is not offered.
- **Errors:** a tool failure returns a fixed message; paths and library text do not reach the model.

## Layout

```
mcp/      server and the code of the three tools (src/), tests (tests/)
agent/    ToolLoopAgent with the step budget and the approval map
scripts/  run-agent.ts (real model) and self-audit.ts (the gate)
docs/     rules, decomposition, prompt log, failure audit
```

## Not verified

- The agent has not been run with a real model: the tests use a scripted model (`MockLanguageModelV4`), which proves the bounds, not the model's judgement.
- Streamable HTTP was not built.
