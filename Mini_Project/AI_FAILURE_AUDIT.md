# AI_FAILURE_AUDIT.md — Lab 6 · Mini project (S3T Pulse)

> Each row is something that went wrong, found by running it. Nothing here comes from memory. Rows A1–A6 repeat what the homeworks found in the deck code, because this project reuses that code and the same traps were still there.

| # | Where | What the AI produced | How it was found | Fix |
| - | ----- | -------------------- | ---------------- | --- |
| A1 | Deck slide 30 (`/media/sign`) | Signs only `timestamp` and `folder`: no `allowed_formats` (any file type), one shared folder (one user's signature writes into another's space), no size limit (signed parameters cannot cap a file). | Compared with the Cloudinary signing rules; read as "who can use this signature". | The API picks `public_id = <folder>/<uid>/<uuid>`, signs `allowed_formats`, accepts only ids the caller owns (`ownsPublicId`), and checks the real `bytes` and `format` through the Admin API before it creates a post or a reel (a refused file is deleted). Same code now serves `kind: 'video'` with its own folder, formats and 50 MB cap. |
| A2 | Deck slide 31 (`audit_wcag_route`) | `page.accessibility.snapshot()`, removed from Playwright 1.66; and a tool that opens any URL it is given (SSRF). | Read the installed type definitions; read the code against "what can the model make this open?". | `locator.ariaSnapshot()`; host allow-list, no credentials, no `file:`/`ftp:`/`javascript:` scheme, other hosts blocked on every sub-request. |
| A3 | `propose_a11y_patch` first design | The model would have supplied the replacement text, so an approval would cover text nobody can predict. | Design review against "a tool that writes without human approval". | The tool takes only `{file}`; deterministic code makes the change; the approver sees the diff. |
| A4 | Agent approval | A resumed run gets a fresh 15 steps after each approval; gating only the tool's name lets a later tool through. | A test with a model that never stops; a test with an unannotated tool. | A second counter for the total; everything not `readOnlyHint: true` needs approval. |
| A5 | Hw_5 page auditor | An error page counted as "no violations" in one browser and as an error in another. | The first CI run failed while the local run passed. | An explicit HTTP ≥ 400 is an error, whatever the browser does. Lesson kept: test with the browser CI uses. |
| A6 | `ci.yml` | A job name that contained `: ` made the workflow invalid YAML, so no job ran. | The workflow showed red with no jobs. | The name is quoted; the file is parsed with js-yaml before every push. |
| B1 | `parsePulseEvent` | Looked the event name up with `name in EVENT_SCHEMAS`. For `'constructor'` and `'__proto__'` the `in` operator is true (inherited keys), so the next line called `safeParse` on a function and threw. | The contract test that feeds those two names. | `Object.hasOwn`. A mutant that goes back to `in` is caught (M2). |
| B2 | `changeStreams.ts` | Waited for the driver's `init` event to say a change stream was ready. The event never fired, and the test hook timed out after 120 s. | The first run of the pulse tests. | Open each stream at the server's `operationTime` (`startAtOperationTime`, from a `ping`), and resume with a token after an error. No event is missed and nothing waits for `init`. |
| B3 | Petition counter | A bare `$inc` counts the same person every time they click. | Designed against the brief ("atomic `$inc`") and the double-submit slides; proven by a burst test. | `$inc` and a unique `(dossierId, uid)` row in ONE transaction (needs a replica set). Five simultaneous signatures of one person count 1; different people all count (test), and mutant M3 (no unique row) is caught. |
| B4 | Reducer | A late event or answer with a smaller signature total would have moved the counter backwards. | Reducer tests with out-of-order events. | The total only grows (`Math.max`); mutant M1 is caught. |
| B5 | Idempotency in the browser | A retry of a failed upload would have made a new request id, so a lost answer could create two reels, posts or reactions. | Reading the retry path; tests assert the same id on the retry. | The id is made once per publish and kept until the API accepts it (`clientRequestId`; unique partial index on `(authorUid, clientRequestId)` in the API). Mutant M8 is caught. |
| B6 | Page layout | At 375 px the page scrolled sideways (scrollWidth 406). My first fix, `minmax(0, 1fr)` on the grids, was **not** the cause. | The Playwright test at three widths; an in-test dump of the elements wider than the screen showed it was the `<h1>` `#JusticeForHimassTanVuu`, one unbreakable word of 390 px. | `overflow-wrap: anywhere` and a `clamp()` font size on headings (the grid fix stays: it was a real, separate risk). |
| B7 | Firebase sign-in | `getAuth()` also installs a popup/redirect resolver that loads `https://apis.google.com/js/api.js`. The strict CSP (`script-src 'self'`) blocked it: a console error and a Lighthouse best-practices score of 92. The e2e console check did not see it. | Lighthouse on the local build (`errors-in-console`). | `initializeAuth` with persistence only (email and password need no resolver). Best-practices rose to 96; the CSP stayed strict. |
| B8 | e2e video fixture | Assumed a browser can record a test video (`MediaRecorder` on a canvas). In this browser it returned 0 bytes, with or without `requestFrame`. | A debug spec, then the same code on `about:blank`. | The fixture is built by hand: the browser encodes one lossy WebP frame (a VP8 key frame) and Node writes it 94 times into a WebM container. Chromium decodes and plays it. It is a fixture, not footage. |
| B9 | e2e CORS check | I expected no `Access-Control-Allow-Origin` for a foreign origin. The server names the one allowed origin in every answer; the browser then refuses a page from another origin. | The test failed on its first run. | The test now asserts the real rule: the header is the allowed origin, never `*`, never the caller's. |
| B10 | CSP test | A test said the local-double origins "reach `connect-src` and nothing else". Serving the doubles' images and videos needs them in `img-src` and `media-src` too. | The e2e run (media blocked). | **A decision, not a bug:** the extras (only for local doubles, refused when `NODE_ENV=production`) now reach `connect-src`, `img-src` and `media-src` (http/https only); the test was rewritten to say so, and still asserts they never reach `script-src`, `style-src`, `default-src`, frames, `base-uri` or forms. Recorded so the change of a test is visible. |
| B11 | Test doubles | My in-memory API answered `POST /api/v2/reels` with the list, because the `GET` branch did not check the method. | A web test showed "data this app does not understand". | The branch checks the method. |
| B12 | axe in Playwright | `AxeBuilder` refuses a page that was not made with `browser.newContext()`. | An exception in the tracker test. | A helper makes visitors in their own context. |
| B13 | e2e stack in CI | The first CI run timed out waiting for the web server, with no clue after the web build: the stack wrote its progress to stdout, which Playwright drops, and the seed step had no time limit. | GitHub Actions, 2026-12-25 (the local run passed in 8 s). | Every step and child now writes to stderr with a timestamp; the build and seed are bounded. The rerun was green; the next red run, now logged, showed the cause: the seed wrote its data and printed it, then `mongoose.disconnect()` never returned on the in-memory replica set, so the process never ended. `seed-cli.ts` now gives disconnect 5 s and exits; the stack exits at once on any start-up failure instead of waiting 240 s. |
| B14 | Deployment on Render | The first build failed with `vite: not found`: with `NODE_ENV=production` set for the service, `npm ci` skips devDependencies, and Vite is one. The API also started with a placeholder `CLIENT_ORIGIN`. | Render build log; a CORS check with `curl`. | Build command `npm ci --include=dev && …`; `CLIENT_ORIGIN` set to the real host and re-checked. The demo data was loaded with the project's own seed command against the live database. |

## What is still not proven

- **Real services:** the live site (2026-12-25) reads from MongoDB Atlas and was seeded there; Firebase, Cloudinary and Pusher are configured on it, but no signed-in action (publish, upload, live event, petition) was run on the live site. The Hw_4 checks show a real Cloudinary upload and a real Pusher event with the same keys.
- **Sentry:** the code is tested with a fake Sentry (init options, measurements, error capture). No event from this build reached a real Sentry project.
- **WebMCP:** the page registers on whatever `document.modelContext` or `navigator.modelContext` offers. Tests use a stand-in built from the documentation; a real browser with WebMCP enabled was not tried, and `requestUserInteraction` is covered by a unit test only.
- **"60 fps":** the app does not encode video. The HUD runs on `requestAnimationFrame` and shows the rate it measures; the e2e asserts at least 20 fps in headless Chrome on a synthetic clip.
- **Lighthouse** ran on the local build and on the live site (numbers in the README); performance on the free Render host varies between runs.
- **Agent with a real model:** not run; the tests use a scripted model.
- **Not built (bonus items):** Postgres, the remote MCP pull-request reviewer, Streamable HTTP.

## Mutation check

Eleven one-line changes were made, one at a time, and the relevant tests run (the script is not in the repository; the changes and results are below). **All eleven were caught.** None survived, so no test was added because of this run.

| # | Change | Caught by |
| - | ------ | --------- |
| M1 | the petition total may go down | reducer test |
| M2 | `in` instead of `Object.hasOwn` | contract test |
| M3 | the unique signature row removed | API: once-only and burst tests |
| M4 | the administrator check removed | API: administrator tests |
| M5 | the consent answer ignored | WebMCP: Deny and Esc tests |
| M6 | agent input not validated | WebMCP: wrong-shape test |
| M7 | gap measured to the last team instead of second from last | contract tests |
| M8 | a retry makes a new request id | reel upload test |
| M9 | `unsafe-inline` allowed for scripts | API header test |
| M10 | ownership prefix without the user id | contract tests |
| M11 | a reload wipes data already shown | reducer test |

A twelfth idea (every CORS origin allowed) was not run.
