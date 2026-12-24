# project-rules.md — Lab 6 · Homework 4

The rules the code was written against (deck slides 19 and 30, the rubric, `AGENTS.md`).

- React 19 `createRoot`; TypeScript strict; Zod on every boundary; types from schemas; rules shared once in `contracts/`.
- Post cards: `<button>` with `aria-pressed`, `key={post._id}`; no console output; targets at least 44 px.
- Upload: browser `FormData`, no hand-set `Content-Type`; progress; optimistic card; Cancel and Retry.
- Real time: bind and unbind in one effect; merge by `_id`; never refetch because of an event.
- API: Express 5 async handlers, one error handler, nothing from a library or stack shown to the client; Mongoose 8 with `await`.
- Signing: the API chooses the `public_id`, binds it to the user, signs all parameters it controls, the secret never leaves the server. The post is created only after the API itself has looked the file up and checked size and format.
- Forbidden: GridFS, media through the API (except the 5 MB avatar), secrets in source or in `VITE_` variables, `.env` committed, `herokuapp.com`, disabling a test or a lint rule to pass a gate.
