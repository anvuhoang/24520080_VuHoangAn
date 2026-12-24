# Lab 6 · Homework 4 — evidence feed with signed direct upload

Written for: the lecturer marking Homework 4, and anyone who wants to run it.

React 19 + TypeScript strict (web), Express 5 + Mongoose 8 (api), Zod contracts shared by both. Media goes **from the browser to Cloudinary** with a signature the API issues; it never passes through the API (the avatar proxy, at most 5 MB, is the one exception).

## What the brief asks, and where it is

| Requirement | Where |
| ----------- | ----- |
| React 19 `createRoot`, strict TS, Zod | `web/src/main.tsx`, `contracts/` |
| Stories carousel, WCAG post cards (button, `aria-pressed`, stable `_id` keys) | `web/src/feed/` (axe test in `e2e/feed.spec.ts`) |
| Native `FormData` upload, progress, optimistic update | `web/src/upload/` (`uploadFile.ts`, `usePendingEvidence.ts`, `PendingCard.tsx`) |
| Pusher delta sync with cleanup, no duplicates | `web/src/feed/`, merge by `_id`; a pending card is hidden when its real post arrives |
| Post schema, timestamps, index on `createdAt` | `api/src/models.ts`: `{createdAt: -1, _id: -1}` (serves newest-first and the reverse) |
| `POST /api/v2/media/sign` | `api/src/app.ts` → `api/src/cloudinary.ts` |
| Firebase Bearer guard, 401 | `api/src/app.ts` |
| No GridFS, no herokuapp | forbidden in `eslint.config.js` |

## The upload, step by step

1. The browser asks `POST /api/v2/media/sign` (Bearer token). The API answers `{uploadUrl, cloudName, apiKey, timestamp, signature, publicId, allowedFormats, ttl}`. The `publicId` is `evidence/<uid>/<uuid>`, chosen by the API.
2. The browser posts a native `FormData` (the signed fields, then `file` last) straight to Cloudinary, with progress and Cancel.
3. The browser calls `POST /api/v2/posts` with `{caption, publicId}`. The API checks that the id belongs to that user, asks Cloudinary's Admin API for the asset, **checks its real size and format** (a refused file is deleted), and builds `mediaUrl` itself. The client never sends a URL.

Signature: SHA-1 of the sorted `name=value` pairs joined with `&`, plus the API secret. The documented Cloudinary test vectors are in `api/tests/cloudinary.test.ts`. Signed parameters cannot cap a file's size, which is why step 3 exists.

## Run it (inside `Homework/Hw_4/`)

```bash
npm ci
npm run verify          # typecheck, lint, tests, end-to-end
```

End-to-end runs on a local stack with doubles (in-memory MongoDB, Firebase Auth emulator, a Cloudinary double that checks signatures, a fake Pusher). It uses the installed Chrome locally.

To run against real services: copy `api/.env.example` to `api/.env` and `web/.env.example` to `web/.env.local`, and fill them in yourself. The Cloudinary **API secret** goes only in `api/.env`; the web file holds public identifiers only.

## Checked against the real services (2026-12-24 and 2026-12-25)

| Service | What was run | Result |
| ------- | ------------ | ------ |
| MongoDB Atlas (12-24) | connect, `syncIndexes`, insert a post, insert it again, delete it | connected; indexes `{authorUid}`, `{publicId}` unique, `{createdAt:-1,_id:-1}`; `createdAt`/`updatedAt` set; second insert refused with code 11000; nothing left behind |
| Cloudinary (12-24) | the API's own `sign()`, then a browser-style `FormData` POST to `api.cloudinary.com` | a changed `public_id` is refused (401 Invalid Signature); a `.txt` file is refused (400, format not allowed): the signed `allowed_formats` works. The valid upload was then refused with 403 "missing permissions (create)": the API key had no role with upload rights |
| Cloudinary (12-25) | the same key after it was given the Master Admin role: `sign()`, browser-style upload of a PNG, the API's `getAsset()`, `remove()`, `getAsset()` again | upload **200**; look-up found it (png, same `public_id`); delete done; look-up after delete: gone. Nothing left behind |
| Pusher Channels (12-25) | a WebSocket client subscribes to a fresh public channel with the key of `.env`; the API's own `createPusherPublisher()` triggers an event with the secret | connected; the server trigger was accepted; **the event arrived on the socket** |
| Firebase Auth | not run against the real project | the end-to-end tests use the official Auth emulator |

On 2026-12-24 Pusher answered `4001` for the key then in `.env`; after the key was copied again from the Channels dashboard (12-25) it works.

