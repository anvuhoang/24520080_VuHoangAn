# project-rules.md — Lab 6 · Mini project (S3T Pulse)

The rules the code was written against: the mini-project brief (deck slides 40–46), the rubric, and `AGENTS.md`.

- **Frontend:** React 19 `createRoot`; React Router v7 (`/dossier/:id`); TypeScript strict; Zod on every boundary; one pure `useReducer` in a Split Context; native `<dialog>` for the sign-in, the drawer and the agent-consent question; layout by `@container` (the sliding drawer appears below 48rem of container width); targets at least 44 px; visible focus rings; text contrast at least 4.5:1; WCAG 2.2 AA checked by axe on every page.
- **Backend:** Express 5 async handlers, one error handler; Mongoose 8 with `await`; Firebase Bearer guard answering 401; administrators are the uids in `ADMIN_UIDS`; CORS allows one origin; strict CSP (`script-src 'self'`), `nosniff`, `Referrer-Policy`, HSTS in production only.
- **Media:** Cloudinary signed direct upload for images and video. The API picks the `public_id`, binds it to the user, signs `allowed_formats`, then checks the real size and format through the Admin API before it creates anything. No media byte passes through the API (the 5 MB avatar proxy excepted).
- **Data:** MongoDB; `Post`, `Reel`, `Dossier`, `Signature`, `Match`, `Reaction`; indexes on `createdAt` and on `(authorUid, clientRequestId)` (unique, partial) for idempotency.
- **Petition:** `$inc` on the dossier and a unique `(dossierId, uid)` row, in one transaction: one signature per person however many times it is sent.
- **Real time:** change streams on the collections, published to one Pusher channel (`pulse`); the browser merges by `_id` and never refetches because of an event.
- **Dual agents:** WebMCP with a consent dialog for the one write; our own MCP server and a bounded `ToolLoopAgent`; both documented in `AGENTS.md`.
- **Observability:** Sentry loaded lazily and only with a DSN; a React error boundary that reports; Core Web Vitals sent as measurements.
- **Forbidden:** see `AGENTS.md`. In particular GridFS, media through the API, secrets in source or `VITE_` variables, `.env` committed, `herokuapp.com`, an agent write without validation and approval, disabling a test or a lint rule to pass a gate.
