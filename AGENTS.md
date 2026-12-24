# AGENTS.md — rules for AI agents (and people) working in this repository

This file is read by coding agents before they change anything. A package may add its own `AGENTS.md`; the closest one wins.

## Layout

```
Exercise/             the Lab 6 exercises: one npm workspace
  Ex_0/               Exercise 0 and the browser side of Sprints 1-2: React 19 + TypeScript strict (Vite)
  Ex_1/               Exercise 1 and the server side of Sprint 2: Express 5 + Mongoose 8
  Ex_2/               Exercise 2 and Sprint 3: MCP server (SDK v2) and the bounded QA agent
  Ex_3/               Exercise 3: Playwright gates (e2e/, local stack with doubles) and the career note
  shared/contracts/   Zod schemas shared by the web app, the API and the tests
  docs/               project rules, decomposition, prompt log, failure audit, verification log
Homework/Hw_4/    Lab 6 homework 4: evidence feed, Cloudinary signed upload (own workspace, own `npm run verify`)
Homework/Hw_5/    Lab 6 homework 5: MCP server (3 tools) and bounded QA agent (own workspace)
Homework/Hw_6/    Lab 6 homework 6: Man Dan FC streak tracker with Sentry (own workspace)
Mini_Project/     Lab 6 mini project: S3T Pulse hub (apps/web, apps/api, packages/contracts, packages/mcp-audit, tests/e2e; own workspace, own `npm run verify`, own AGENTS.md)
.github/workflows/    the gates below, on every push and pull request
```

## Setup and commands (run inside `Exercise/`)

Node 22.18 or newer (TypeScript files are run directly).

```bash
npm ci
npm run typecheck   # tsc, strict, zero errors
npm run lint        # eslint, zero warnings
npm run test        # Vitest in every package (starts MongoDB in memory)
npm run audit       # the repository's own MCP tools: secrets and buttons
npm run e2e         # Playwright (locally uses the installed Chrome)
npm run verify      # all five, in this order
```

A change is not finished until `npm run verify` passes.

## Code rules

- TypeScript strict. No `any`, no `@ts-ignore`.
- Every value that crosses a boundary (HTTP body, API answer, real-time event, environment) is parsed with Zod. Types come from the schema (`z.infer`).
- Shared rules live in `Exercise/shared/contracts`. Do not copy a rule into the web app or the API.
- React: function components, `createRoot`; derived data is computed while rendering; every effect that starts something returns its cleanup; no `useEffect` for form validation.
- Semantic HTML: no clickable `<div>`/`<span>`; every control has a name; `useId` for labels; errors in `aria-describedby`.
- CSS Modules with the tokens of `index.css`; no hard-coded colours in a module.
- Express: async handlers (no try/catch just to forward errors); one error handler; never send a stack trace or a library message to the client.
- Bug fixes start with a test that fails because of the bug.

## Strictly forbidden

- `gridfs-stream`, `multer-gridfs-storage`, media in MongoDB, media through the API server (the avatar proxy, at most 5 MB, is the one exception)
- `ReactDOM.render`, the Node `form-data` package in the browser, Firebase compat/v8 APIs
- Mongoose callbacks, `useNewUrlParser`, `useUnifiedTopology`
- secrets, private keys or connection strings in source files; committing any `.env` file; `*.herokuapp.com` URLs
- a secret in a `VITE_` variable (it ships to the browser)
- an agent loop without a step limit, or a tool that writes without human approval
- disabling a test or a lint rule to make a gate pass

## Git

- Small commits with conventional messages: `feat(ex0): …`, `test(ex3): …`, `docs(lab6): …`.
- Never `git add -A` from the repository root; add the paths of the change.
- Do not commit or push unless the owner asks. No AI co-author trailer.
