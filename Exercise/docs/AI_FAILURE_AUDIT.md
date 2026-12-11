# AI_FAILURE_AUDIT.md — Lab 6 · Exercises

> Part A: failures in code the assistant generated for this exercise. Part B: defects in the deck's reference code, which was **not** copied into the app. Part C: what is still open.
> Prompt numbers refer to [PROMPT_LOG.md](PROMPT_LOG.md). Commit numbers refer to the plan in [TASK_DECOMPOSITION.md](TASK_DECOMPOSITION.md#5-commit-plan): the failures of part A were fixed **before** the first commit, so the faulty versions are not in the history and the hash is that of the commit that introduces the fixed file.
> The deck also asks to log `gridfs-stream`, `ReactDOM.render`, MCP v1 tool definitions and missing Multer limits "when the AI generated them". None of those was generated here, so there is no entry for them.

---

## Part A — generated code

### A1. The presigned upload URL carried the checksum of an empty file

- **Date:** 2026-12-11
- **Prompt:** row 2 — "sign a PUT for a short time, bound to the type and size the API checked".
- **Faulty AI output** (`Exercise/Ex_1/src/storage.ts`, first version):
  ```ts
  const client = new S3Client({
    region: config.region,
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  ```
  Printing the query of the signed URL showed `x-amz-checksum-crc32 = AAAAAA==` and `x-amz-sdk-checksum-algorithm = CRC32`.
- **Root cause:** since 2025 the AWS SDK adds a CRC32 to every `PutObject` by default. When it presigns there is no body yet, so it is the CRC32 of nothing. The client configuration a model writes from older examples looks complete.
- **Verified fix:** `requestChecksumCalculation: 'WHEN_REQUIRED'` (and the same for response validation). Test: `configAndStorage.test.ts` › "does not put the checksum of an empty body into the URL". Removing the line makes it fail.
- **Commit:** #3.

### A2. The first storage double could not check a signature, the second refused valid ones

- **Date:** 2026-12-11
- **Prompt:** row 6 — "an end-to-end test where the browser really uploads to the signed URL, without a cloud account".
- **Faulty AI output:** first an off-the-shelf S3 emulator (`s3rver`), then a hand-written double that verified SigV4 with the wrong payload hash.
- **What happened:** `s3rver` answered `200` to a larger body, to another content type and to another key, so a test against it would pass with a broken signature. The first own double answered `403` to correctly signed uploads: the page showed `Not published: The storage refused the file (403).`
- **Root cause:** an emulator was assumed to enforce what the real service enforces. In the double, the `x-amz-content-sha256` header of a presigned request (`UNSIGNED-PAYLOAD`) was not rebuilt the way the signer built it.
- **Verified fix:** `Exercise/Ex_3/e2e/fake-storage.ts` re-signs the request with `@smithy/signature-v4`. Probe: as signed `200`; larger body, other type, other key, longer expiry, expired URL: `403`. The end-to-end test "the API and the storage refuse what the browser would never send" keeps it so. `s3rver` was removed.
- **Commit:** #6.

### A3. A custom error message that Zod 4 never showed

- **Date:** 2026-12-11
- **Prompt:** row 2 — "refuse to start without `MONGODB_URI`, and say how to fix it".
- **Faulty AI output:**
  ```ts
  MONGODB_URI: z.string().trim().min(1, { error: 'MONGODB_URI is missing. Copy .env.example to .env and set it.' }),
  ```
- **What happened:** `expected [Function] to throw error matching /MONGODB_URI is missing/ but got 'Invalid input: expected string, received undefined'`.
- **Root cause:** in Zod 4 a missing value fails the type check, and the message of `.min()` belongs to a later check that never runs.
- **Verified fix:** `z.string({ error: … })` as well. Test: "refuses to start without MONGODB_URI".
- **Commit:** #3.

### A4. A model export that does not type-check in strict mode

- **Date:** 2026-12-11
- **Prompt:** row 2.
- **Faulty AI output:** `export const Post = mongoose.models['Post'] ?? mongoose.model('Post', postSchema);`
- **What happened:** `src/app.ts(63,29): error TS2349: This expression is not callable. Each member of the union type … has signatures, but none of those signatures are compatible with each other.`
- **Root cause:** `mongoose.models[...]` is `Model<any>`; the union with the typed model has no callable `find`. This common snippet comes from JavaScript projects.
- **Verified fix:** build the typed model in `createPostModel()` and give the cached one that type. Check: `npm run typecheck`.
- **Commit:** #3.

### A5. The secret scanner reported a password field as a secret

- **Date:** 2026-12-11
- **Prompt:** row 5 — "find hardcoded secrets, without noise".
- **Faulty AI output:** the `hardcoded-secret` rule matched `password' : 'new-password'` in `autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}`.
- **Root cause:** a line-based pattern cannot tell a value from the HTML keyword of the same shape. Its own tests used only planted positives and obvious placeholders.
- **Verified fix:** the three `autocomplete` values are excluded; test "does not mistake the autocomplete values of a password field for a password". Found by running the tool on this repository, which is why `npm run audit` is a CI gate.
- **Commit:** #5.

### A6. All tests passed while 18 protections could be removed

- **Date:** 2026-12-11
- **Prompt:** rows 2–5 — each asked for the code with its tests.
- **Faulty AI output:** a suite of 192 passing tests that looked complete.
- **What happened:** the source was broken one change at a time (row 7). 21 of the first 62 changes went unnoticed; 18 of them were real holes. Among them: a `mediaUrl` with `..` that climbs into another user's folder, a Bearer pattern without `^`, `exists()` treating "access denied" as "not uploaded", the second upload token never requested, an upload not aborted when the page closes, a double sign-in request, a step budget that started again after every approval, and a library message sent to the model.
- **Root cause:** the tests were written by the same author as the code, from the same idea of it: they show the happy path and the failures already thought of. A guard nobody tests is a guard nobody notices losing.
- **Verified fix:** 20 tests added. All 18 are caught now; the last 3 changes are equivalent (see below).
- **Commit:** #3, #4, #5.

| Surviving change | Why it cannot be seen |
| ---------------- | --------------------- |
| `credentialErrors` keeps the last message instead of the first | each field can fail only one check at a time |
| the feed sorts by `createdAt` only | the index `{ createdAt: -1, _id: -1 }` already returns ties by `_id`; the explicit sort stays in case the index changes |
| `content-length` removed from `signableHeaders` | the presigner signs it anyway when `ContentLength` is set; only `content-type` needs to be named |

---

## Part B — the deck's reference code

Run on 2026-12-11. Each contract is copied as written into a test, so the behaviour can be reproduced: `Exercise/Ex_0/tests/deckReference.test.tsx` and `Exercise/Ex_1/tests/deckReference.test.ts`.

| Slide | What the test shows | Here instead |
| ----- | ------------------- | ------------ |
| 23 | `useState(initialPosts)` ignores posts that arrive later: a feed loaded from the API stays empty | state merged by `_id` (`useFeed`) |
| 23 | `z.string().url()` accepts `javascript:` and `data:` URLs as media | only `http(s)` |
| 24 | after a `401` it sends the file to `"undefined"`; a refused `PUT` looks like success; no progress bar; `Bearer undefined` when signed out; after a network failure the input stays disabled | every answer is checked; progress, cancel, `finally` |
| 25 | invalid type or size gives `500`, not `400`; signs sizes `-1` and `1.5` | one Zod schema, `.strict()` |
| 25 | only `host` is signed, so type and size are not bound | both bound |
| 25 | CRC32 of an empty body in the URL; no endpoint, so an R2 bucket is addressed at Amazon; `Date.now()` keys collide | `WHEN_REQUIRED`, `S3_ENDPOINT`, `randomUUID()` |

Read but **not** run: slide 26's tool answers "Clean" without scanning anything, slide 27 names a retired model id, and slide 32 uses Node 20.

---

## Part C — still open

- **MongoDB driver advisories.** Mongoose 8 asks for driver `~6.20.0`. The driver is overridden to `6.22.0`, which fixes "timeout can expose other users' replies" (GHSA-77w5-j825-v4qm). Two remain, both fixed only in driver 7.8 or later, which needs Mongoose 9: GHSA-qmhq-mh7j-xr7c (critical: SRV validation, concerns `mongodb+srv://` connection strings) and GHSA-c5cf-gf4q-92vj (moderate: OIDC authentication, not used here). The deck asks for Mongoose 8, so the upgrade was not made.
- **No rate limit** on signing, posting or the avatar.
- **Uploaded bytes are not inspected** after a direct upload: the signature binds the declared type and the size, not the content. Only the avatar, which passes through the API, is checked by its first bytes.
- **Orphaned objects:** an upload that is never turned into a post stays in the bucket; a lifecycle rule would be needed.

## Not verified

A real R2 or S3 bucket (and its CORS rule), a real Firebase project, real Pusher, the agent with a real language model (no API key: its limits were tested with a scripted model), the workflow on GitHub (nothing was pushed), Chrome DevTools MCP, browsers other than Chrome, and a screen reader.
