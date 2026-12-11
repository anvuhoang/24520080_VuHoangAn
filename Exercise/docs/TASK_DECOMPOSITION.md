# TASK_DECOMPOSITION.md — Lab 6 · Exercises

> Scope: Exercises 0.1, 0.2, 1.1, 1.2, 2.1, 2.2, 3.1, 3.2 and the in-class Sprints 1–3. The homeworks are not part of this work.
> Rules for generated code: [AGENTS.md](../../AGENTS.md) at the repository root.

## 1. Layout

```
Exercise/             the Lab 6 exercises: one npm workspace
  Ex_0/               Exercise 0 and the browser side of Sprints 1-2: React 19 + TypeScript strict (Vite)
  Ex_1/               Exercise 1 and the server side of Sprint 2: Express 5 + Mongoose 8
  Ex_2/               Exercise 2 and Sprint 3: MCP server (SDK v2) and the bounded QA agent
  Ex_3/               Exercise 3: Playwright gates (e2e/, local stack with doubles) and the career note
  shared/contracts/   Zod schemas shared by the web app, the API and the tests
  docs/               project rules, decomposition, prompt log, failure audit, verification log
.github/workflows/    the gates below, on every push and pull request
```

One folder per exercise. The exercises are parts of one system, so the folders share one `npm` workspace and the contracts. CI and `AGENTS.md` stay at the root because GitHub and coding agents look for them there.

## 2. Contract

| What | Shape |
| ---- | ----- |
| `POST /api/v2/media/sign` | Bearer ID token. Body `{ mimeType: image/jpeg\|png\|webp, size: 1 … 5 MB }`, nothing else. `200 { uploadUrl, publicUrl, key, expiresIn: 120, requiredHeaders }` · `400` · `401` · `503` without storage |
| `PUT <uploadUrl>` | Straight to storage. Type and length are part of the signature. |
| `POST /api/v2/posts` | Bearer ID token. Body `{ caption: 1 … 500, mediaUrl }`; `mediaUrl` must be the caller's own finished upload. `201 Post` · `400` · `401` |
| `GET /api/v2/posts?limit=&before=` | `200 Post[]`, newest first, `limit` 1 … 50 (default 20) |
| `POST /api/v2/avatar` | Bearer ID token, `multipart/form-data` field `avatar`, at most 5 MB, declared type and first bytes must agree. `201 { avatarUrl }` · `400` · `413` |
| `Post` | `{ _id, authorUid, username, caption, mediaUrl, createdAt }` |
| Real-time | channel `posts`, event `inserted`, payload `Post`; the page merges it by `_id` |
| UI | `<StoriesStrip/>`, `<EvidenceUploadForm/>`, `<PostStream/>`, `<PostCard/>` with Like, Verify (`aria-pressed`) and Share buttons; `usePusherDelta(source, onPost)` |
| MCP | `check_env_leaks({ dir })`, `audit_wcag_buttons({ dir })` → `structuredContent { clean, scannedFiles, findings[] }`, `isError: true` when something is found or the scan cannot run |
| Agent | `ToolLoopAgent`, at most 15 model steps for a whole run, `applyPatch` only after a person approves that call |

## 3. Blocks

| ID | Block | Deck | Done when |
| -- | ----- | ---- | --------- |
| 0 | Workspaces, strict TypeScript, ESLint, Vitest | 0.1 | `typecheck` and `lint` pass with zero findings |
| 1 | Contracts | 0.1, 23 | the rules are tested once, in one place |
| 2 | API: model, auth guard, signed upload, posts, avatar | 1.1, 1.2, Sprint 2, slides 24–25 | integration tests on a real MongoDB; invalid input is 400, no token is 401 |
| 3 | Web: auth, upload with progress, feed, real-time delta | 0.1, 0.2, Sprint 1, Sprint 2 | component tests; no console warning; keyboard reaches every control |
| 4 | MCP server and tools | 2.1, Sprint 3, slides 26–27 | a planted secret and a planted clickable `<div>` come back as `isError: true` over the protocol |
| 5 | Bounded agent | 2.2 | with a scripted model: stops at the step limit; writes nothing without approval |
| 6 | End-to-end and MCP snapshot | Sprint 3, 3.1 | the whole flow runs in a real browser against the local stack |
| 7 | CI gates | 3.1 | typecheck, lint, test, audit, e2e on push and pull request |
| 8 | Docs | 3.2, rubric | audit entries with proof |

**Checkpoint before each commit:** `npm run verify`.

## 4. Choices that differ from the deck

| Deck | Here | Why |
| ---- | ---- | --- |
| Slide 23–25 contracts used as given | kept as `deckReference` tests, not copied into the app | each has a defect that a test reproduces (audit, part B) |
| Mongoose 8 | Mongoose 8, with the MongoDB driver overridden to 6.22.0 | fixes one advisory; two remain until Mongoose 9 (audit, "Open") |
| Step limit 20 (Ex 2.2) and 15 (slide 27) | 15 | the lower of the two |
| `anthropic/claude-3-5-sonnet-20241022` | model id read from `AGENT_MODEL` | the deck's id is a retired model |
| Node 20 in CI | Node 24 | TypeScript files are run directly |
| TypeScript latest | `~6.0.3` | the linter's parser does not support 7 yet |

## 5. Commit plan

The owner makes the commits; they are listed in order. Hashes are filled in afterwards (`git log --oneline`).

| # | Message | Paths |
| - | ------- | ----- |
| 1 | `chore(lab6): scaffold the workspaces and project rules` | `AGENTS.md`, `.gitignore`, `Exercise/{package.json, package-lock.json, tsconfig.base.json, eslint.config.js}` |
| 2 | `feat(lab6): shared Zod contracts for posts, media and sign-in` | `Exercise/shared` |
| 3 | `feat(ex1): Express 5 API with signed uploads and a bounded avatar proxy` | `Exercise/Ex_1` |
| 4 | `feat(ex0): React 19 feed with direct upload and real-time delta` | `Exercise/Ex_0` |
| 5 | `feat(ex2): MCP audit server and bounded QA agent` | `Exercise/Ex_2` |
| 6 | `test(ex3): end-to-end run on a local stack and MCP snapshot audit` | `Exercise/Ex_3/e2e`, `Exercise/playwright.config.ts` |
| 7 | `ci(ex3): type check, lint, tests, audit and end-to-end gates` | `.github/workflows/ci.yml` |
| 8 | `docs(lab6): project rules, decomposition, prompt log, failure audit and READMEs` | `Exercise/docs`, `Exercise/Ex_3/CAREER_SKILLS.md`, `Exercise/README.md`, `README.md` |

The workspaces depend on each other, so the gates are meant to pass from commit 6 on, not after every commit.
