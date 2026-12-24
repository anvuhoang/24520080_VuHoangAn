# TASK_DECOMPOSITION.md — Lab 6 · Homework 4

| Block | Work | Done when |
| ----- | ---- | --------- |
| 1 | Contracts: sign request/response, `CreatePost {caption, publicId}`, `ownsPublicId`, magic-byte sniffing | 40 contract tests |
| 2 | `cloudinary.ts`: signature, Admin API lookup, delete, avatar upload | documented signature vectors pass; bad signatures and credentials refused by the fake |
| 3 | API: sign route, posts route with ownership and size/format check, 409 on duplicate, avatar | 92 API tests on a real in-memory MongoDB |
| 4 | Web: direct upload, optimistic pending card, Retry/Cancel/Dismiss, Pusher merge | 64 web tests |
| 5 | End-to-end on a local stack | 8 Playwright tests, including axe, oversize refused and deleted, tampered `public_id` rejected |
| 6 | Documents, README, audit | `npm run verify` passes |
