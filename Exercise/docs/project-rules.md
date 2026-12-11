# project-rules.md — Lab 6 · Exercises

> The rules the code of these exercises was written against: the requirements of the Lab 6 deck, as they were put into the prompts. This file collects them in one place and was written after the code.
> The short version that coding agents read is [AGENTS.md](../../AGENTS.md); where the two differ, this file is the detail and `AGENTS.md` is the rule.

## 1. Language and tools

- TypeScript strict in every package. No `any`, no `@ts-ignore`.
- npm workspaces; Node 22.18 or newer. TypeScript stays on `~6.0.3` while the linter's parser does not support 7.
- `npm run verify` (typecheck, lint, tests, self-audit, end-to-end) passes before a change is finished.

## 2. Boundaries and schemas

- Every value that crosses a boundary (HTTP body, API answer, real-time event, environment) is parsed with Zod; types come from the schema.
- A rule used on both sides lives once, in `shared/contracts`.
- Media URLs are `http` or `https` only.

## 3. React (Exercise 0, Sprint 1)

- `createRoot`; function components; derived data is computed while rendering.
- One authentication subscription; an effect that starts something returns its cleanup (`unbind_all`, `disconnect`, abort).
- Real-time posts are merged into the feed by `_id`; the feed is not fetched again because of an event.
- Lists use a stable `key={post._id}`. No `console.log` in components.
- Dialogs are native `<dialog>`, forms use `onSubmit`, labels use `useId`, errors are linked with `aria-describedby`.
- Controls are `<button>` or `<a href>`, never a clickable `<div>`; each has a name; toggles use `aria-pressed`.
- File uploads through the API use the browser's `FormData`, with no `Content-Type` set by hand.
- CSS Modules with the tokens of `index.css`; targets at least 44 px.

## 4. Server and media (Exercise 1, Sprint 2)

- Express 5 async handlers; one error handler; no stack trace or library message in a response.
- Mongoose 8 with `async`/`await`; no callbacks, no deprecated connect options.
- Media goes from the browser to object storage with a presigned `PUT`: at most 300 s (120 here), bound to content type and size.
- Allowed: `image/jpeg`, `image/png`, `image/webp`, at most 5 MB.
- Every mutation needs a verified Firebase ID token. The author comes from the token, never from the body.
- A file that does pass through the API (the avatar) is limited by Multer (2.3.0 or newer) and checked by its first bytes.

## 5. MCP server and agent (Exercise 2, Sprint 3)

- `@modelcontextprotocol/server` v2 with `registerTool`, input and output schemas.
- On stdio only protocol messages go to stdout; logs go to stderr.
- Tools read only inside the given root; a found secret is never returned.
- A finding or a failed scan is `isError: true`.
- An agent has a step limit; a tool that writes runs only after a person approves that call.

## 6. Forbidden

`ReactDOM.render` · `gridfs-stream`, `multer-gridfs-storage`, media in MongoDB · Node `form-data` in the browser · Firebase compat/v8 · secrets or connection strings in source, committed `.env` files, a secret in a `VITE_` variable · Heroku URLs · disabling a test or a lint rule to make a gate pass.

## 7. Git

Small conventional commits; no `git add -A` from the root; no AI co-author trailer; the owner of the repository commits.
