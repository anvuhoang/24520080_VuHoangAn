# project-rules.md — Lab 5 · Homework 3 (Multi-Room Chat)

The rules of [Exercise 1](../../Ex_1/docs/project-rules.md) apply (React 19, plain JSX, Express 5, Mongoose 8, semantic HTML, CSS tokens, 44 px targets, no secrets in source). This homework adds:

1. Every read, write and channel subscription needs a verified Firebase ID token. The author of a message comes from the token.
2. Channels are private (`private-room-<id>`). The two room ids are an allow-list for the routes, the channel signature and the change stream.
3. The route only writes. The change stream is the single path to the other readers.
4. One Pusher client per signed-in session. Switching rooms changes the subscription, not the socket. This replaces rule 7.1's `client.disconnect()` in the room hook.
5. Configuration comes from the environment. There is no demo account and no fallback token.
6. The server refuses `FIREBASE_AUTH_EMULATOR_HOST` in production.
7. The layout follows the workspace width (`@container`, 600 px). `aria-expanded` is on the toggle button.
8. The rooms, names and story are course fiction. No claim is made about a real person.
