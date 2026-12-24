# AI_FAILURE_AUDIT.md — Lab 6 · Homework 4

| # | Where | What was wrong | How found | Fix |
| - | ----- | -------------- | --------- | --- |
| B1 | Deck slide 30 (`/media/sign`) | Signs only `timestamp` and `folder`, no `allowed_formats`: any signed upload may be any file type. | Compared with the signing rules of the Cloudinary documentation. | `allowed_formats` is signed; the browser sends the same value. |
| B2 | Deck slide 30 | The `folder` is shared by all users and not bound to the caller: one user's signature can write into another's space. | Reading the code against "who can use this signature". | The API picks `public_id = evidence/<uid>/<uuid>`; the posts route accepts only ids that belong to the caller (`ownsPublicId`). |
| B3 | Deck slide 30 | No size limit. Signed parameters cannot cap a file. | Documentation has no such parameter. | After the upload the API reads the real `bytes` and `format` from the Admin API and deletes a refused file. |
| B4 | `EvidenceUploadForm` | A double click handed the same file over twice. | Web test. | A `handedOver` ref. |
| B5 | `UploadResultSchema` | Required https; the local test double speaks http, so every end-to-end upload failed. | First Playwright run. | `https?`, because the real service is https and the double is local only. |
| B6 | Duplicate `publicId` | A second post for the same asset would have surfaced as a 500 (unmapped Mongo error). | Reading the error handler. | Unique index, error code 11000 mapped to 409. |
| B7 | Test data | Concurrent fake uploads reused one public id. | Failing web test. | A separate counter. |
| B8 | Real-service run (Atlas, Cloudinary, Pusher) | The tests passed with doubles, but the real run found three things the doubles could not: the Cloudinary key had no `create` permission (403); the Pusher key was refused on every cluster (4001); `MONGODB_URI` had no database name, so data went to the default `test` database. | Running the real services, 2026-12-24. | Reported to the owner as credential and configuration fixes (the code was not at fault); recorded in the README table. Re-checked 2026-12-25 after the owner gave the Cloudinary key the Master Admin role and copied the Pusher key again: a real upload, look-up and delete, and a real Pusher event, all passed. A local resolver that cannot answer SRV queries also blocked Atlas until public DNS was used for the check. |
| B9 | Deployment on Render (2026-12-25) | Four configuration mistakes stopped or broke the first deploy: `CLIENT_ORIGIN` empty (the API refuses to start in production, by design); a password with `@` not encoded in `MONGODB_URI` (Atlas "bad auth"); the static site's `/api/*` rewrite and `CLIENT_ORIGIN` still pointing at the example host names of the instructions; the Firebase web settings missing from the static build. | Render logs; `curl` on both services; the live page in Edge. | The first three fixed and re-checked (posts 200 through the rewrite, CORS names the real site, 401 without a token). The fourth is still open: the live page shows "Signing in is not configured on this build". Lesson: instructions with example host names need a check that the real names replaced them. |

## Not proven

- Real Cloudinary: a changed `public_id` was refused (401) and a `.txt` file was refused (400); on 2026-12-25, with the key given the Master Admin role, a valid upload, the Admin API look-up and the delete passed. The oversize check and an expired timestamp were not tried against the real service.
- Real Pusher delivery: passed on 2026-12-25 (the API's publisher triggered, a socket received the event).
- A full run on real Firebase: not run; the live site has no Firebase web settings yet, so nobody can sign in there.

## Mutation check

Six one-line changes were made and the tests run: the signature loses its `signature` exclusion; the API secret is left out of the hash; the ownership prefix check is removed; the name-length cap is raised to 640; the size limit is multiplied by 100; the ownership check in the posts route is removed. Five were caught at once. **One survived: nothing tested the 64-character cap on a name** (B9). A test was added (accepts 64, refuses 65); the mutant is now caught. The 41 contract tests, 92 API tests and 64 web tests pass.
