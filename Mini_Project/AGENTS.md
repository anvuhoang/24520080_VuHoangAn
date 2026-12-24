# AGENTS.md — rules for AI agents (and people) working in this project

This file is read by coding agents before they change anything, and it describes the agents this project ships. The closest `AGENTS.md` wins.

## Layout

```
apps/web/          React 19 + TypeScript strict (Vite): the hub
apps/api/          Express 5 + Mongoose 8: REST, signed media, change streams -> Pusher, serves the built web
packages/contracts/  Zod schemas and pure rules shared by web, api and tests (@s3t/contracts)
packages/mcp-audit/  MCP server (SDK v2, 3 tools) and the bounded QA agent
tests/e2e/         Playwright against a local stack with doubles
scripts/           self-audit.ts (the gate that talks to our own MCP server), run-agent.ts
docs/              rules, decomposition, prompt log, README tables
AI_FAILURE_AUDIT.md  what the AI got wrong, found by running it
```

## Commands (run in this folder)

Node 22.18 or newer (TypeScript files run directly).

```bash
npm ci
npm run typecheck   # tsc strict in every workspace and in tests/e2e
npm run lint        # eslint, zero warnings
npm run test        # Vitest everywhere (MongoDB replica set in memory)
npm run audit       # our own MCP server audits our own sources
npm run e2e         # Playwright (locally the installed Chrome; CI=1 uses Playwright's Chromium)
npm run verify      # all five, in this order
```

A change is not finished until `npm run verify` passes.

## Code rules

- TypeScript strict. No `any`, no `@ts-ignore`.
- Every value that crosses a boundary (HTTP body, API answer, real-time event, WebMCP tool input, environment) is parsed with Zod. Types come from the schema.
- Shared rules live in `packages/contracts`. Do not copy a rule into the web app or the API.
- State: ONE pure reducer (`apps/web/src/state/hubReducer.ts`) in a Split Context (state and dispatch are separate contexts). Data from the first page, from an own action and from a real-time event all go through it.
- React: function components, `createRoot`; derived data is computed while rendering; every effect that starts something returns its cleanup; no `useEffect` for validation.
- Semantic HTML: no clickable `<div>`/`<span>`; every control has a name; `useId` for labels; errors in `aria-describedby`; targets at least 44 px; native `<dialog>` for every modal.
- CSS Modules with the tokens of `index.css`; no hard-coded colour in a module.
- Express: async handlers; one error handler; never send a stack trace or a library message to the client. Mutations are idempotent through `clientRequestId`; counters use `$inc` inside a transaction with a unique row per person.
- Real-time events: one channel `pulse`, five event names, each with a schema in `packages/contracts/src/events.ts`. The browser parses every event with `parsePulseEvent` and drops anything else.
- Bug fixes start with a test that fails because of the bug.

## Strictly forbidden

- `gridfs-stream`, `multer-gridfs-storage`, media in MongoDB, media through the API server (the avatar proxy, at most 5 MB, is the one exception)
- `ReactDOM.render`, the Node `form-data` package in the browser, Firebase compat/v8 APIs
- Mongoose callbacks, `useNewUrlParser`, `useUnifiedTopology`
- secrets, private keys or connection strings in source files; committing any `.env` file; `*.herokuapp.com` URLs
- a secret in a `VITE_` variable (it ships to the browser)
- an agent loop without a step limit, or a tool that writes without human approval
- an AI agent write (WebMCP or MCP) whose input is not validated with Zod
- `unsafe-inline` or `unsafe-eval` in the Content-Security-Policy
- disabling a test or a lint rule to make a gate pass

## The agents in this project

### 1. In the browser: WebMCP (`apps/web/src/webmcp/`)

Registered with `document.modelContext ?? navigator.modelContext` when the browser has one; nothing happens otherwise. Unregistered through the `AbortSignal` when the page goes away. `public/llms.txt` tells crawlers and agents what is public.

| Tool | Writes? | Input | Notes |
| ---- | ------- | ----- | ----- |
| `get_latest_evidence` | no (`readOnlyHint: true`) | none | the five newest posts from the page state |
| `list_dossiers` | no | none | id, title, signature total |
| `get_losing_streak` | no | none | Man Dan FC consecutive defeats and gap to second from bottom |
| `sign_petition` | **yes** (`readOnlyHint: false`) | `{dossierId}` (24 hex characters, strict) | validated with Zod, the dossier must exist on the page, then **the person must press Allow** in a native `<dialog>` (through `agent.requestUserInteraction` when the browser provides it). Deny, Esc, a second question while one is open, and not being signed in all write nothing. |

### 2. Developer tooling: our own MCP server (`packages/mcp-audit`) and the QA agent

Server: MCP SDK v2, stdio only (stdout carries JSON-RPC, logs go to stderr).

| Tool | `readOnlyHint` | Input | Output |
| ---- | -------------- | ----- | ------ |
| `scan_env_secrets` | `true` | `{dir}` relative to the root | findings (file, line, rule, message); a secret's value is never returned |
| `audit_wcag_route` | `true` | `{url}` of a **local** page | violations read from the accessibility tree (`locator.ariaSnapshot()`) |
| `propose_a11y_patch` | **`false`** | `{file}` only | the fixes, the skipped cases and the unified diff; writes only after approval |

Agent (`ToolLoopAgent` from the AI SDK):

- **Step limit:** `MAX_STEPS = 15`, `stopWhen: isStepCount(15)`, and a second counter for the TOTAL of a run, because the count restarts after every approval pause.
- **Approval:** `toolApproval` is built from the annotations: every tool that is not `readOnlyHint: true` needs `user-approval`, and `propose_a11y_patch` is named explicitly. The approver sees the diff first.
- **Scope:** the file tool works inside the project root only; the page auditor opens only `localhost`, `127.0.0.1`, `[::1]`, no credentials in the URL, and blocks any sub-request or redirect to another host.
- **Run it:** `node scripts/run-agent.ts <project folder> [page URL]` with your own `AI_GATEWAY_API_KEY` and `AGENT_MODEL` in your shell. The tests use a scripted model and prove the limits, not the model's judgement.

## Git

- Small commits with conventional messages: `feat(mini): …`, `test(mini): …`, `docs(mini): …`.
- Never `git add -A` from the repository root; add the paths of the change.
- Do not commit or push unless the owner asks. No AI co-author trailer.
