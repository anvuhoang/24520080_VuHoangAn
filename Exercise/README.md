# Lab 6 — Exercises

The exercises of Lab 6, one folder each. All commands below run in this folder. They are parts of one system (an evidence feed, its upload API and an MCP agent that audits it), so they share one `npm` workspace and the Zod contracts instead of each carrying a copy.

| Folder | Exercise | What it is |
| ------ | -------- | ---------- |
| [`Ex_0/`](Ex_0) | 0.1, 0.2, Sprint 1, Sprint 2 (browser) | React 19 and TypeScript: sign-in dialog, feed, stories strip, upload with progress, live updates merged by `_id` |
| [`Ex_1/`](Ex_1) | 1.1, 1.2, Sprint 2 (server) | Express 5 and Mongoose 8: signed PUT bound to type and size, posts, Firebase ID token guard, avatar proxy (Multer, magic bytes) |
| [`Ex_2/`](Ex_2) | 2.1, 2.2, Sprint 3 | MCP tools `check_env_leaks` and `audit_wcag_buttons`; an agent with a step limit that writes only after approval |
| [`Ex_3/`](Ex_3) | 3.1, 3.2 | Playwright gates against a local stack, and the [career note](Ex_3/CAREER_SKILLS.md). The other parts of 3.1 must sit at the root: [`AGENTS.md`](../AGENTS.md) and [`ci.yml`](../.github/workflows/ci.yml) |
| [`shared/contracts/`](shared/contracts) | — | The schemas used by both sides |

## Run the checks (no account needed)

Node 22.18 or newer, and Google Chrome for the browser tests.

```bash
npm ci
npm run verify      # typecheck, lint, 212 tests, self-audit, 8 end-to-end tests
```

The first run downloads a MongoDB binary. The end-to-end tests start their own database, sign-in emulator, storage double and Pusher double.

## Run the app with real services

```bash
cp Ex_1/.env.example Ex_1/.env          # MongoDB, Firebase project, R2 or S3, Pusher
cp Ex_0/.env.example Ex_0/.env.local    # public Firebase and Pusher identifiers only

npm start -w @lab6/api        # port 3006
npm run dev -w @lab6/web      # port 5173, forwards /api to the API
```

Only `MONGODB_URI` is required to start. Without storage settings uploads answer `503`; without Firebase nobody can sign in; without Pusher there are no live updates. The bucket needs a CORS rule that allows `PUT` with `Content-Type` from the web origin.

## MCP server and agent

```bash
node Ex_2/src/index.ts <project folder>                 # stdio server for any MCP host
AI_GATEWAY_API_KEY=… AGENT_MODEL=<provider/model> node Ex_2/scripts/run-agent.ts <project folder>
```

## Documents

| File | Content |
| ---- | ------- |
| [`TASK_DECOMPOSITION.md`](docs/TASK_DECOMPOSITION.md) | Layout, contract, blocks, differences from the deck, commit plan |
| [`PROMPT_LOG.md`](docs/PROMPT_LOG.md) | One row per batch, with what was changed after the checks |
| [`project-rules.md`](docs/project-rules.md) | The rules the code was written under |
| [`AI_FAILURE_AUDIT.md`](docs/AI_FAILURE_AUDIT.md) | Failures with proof and fix, defects of the deck's code, open points |
| [`VERIFICATION.log`](docs/VERIFICATION.log) | Output of the gates and the Playwright MCP snapshot |

## Not verified

No real cloud storage, Firebase project, Pusher account or language model was used, the workflow has not run on GitHub, only Chrome was tested and no screen reader was used. Two advisories of the MongoDB driver stay open while the project is on Mongoose 8 (see the audit).

The names, posts and images are invented test data.
