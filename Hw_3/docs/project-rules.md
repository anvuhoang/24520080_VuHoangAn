# project-rules.md — Lab 5 · Homework 3 (Multi-Room Chat)

> Stack: React 19 · Vite 7 · Express 5 · Mongoose 8 · ES2024 · plain JSX (no TypeScript).
> These rules are mandatory. Any generated code that breaks a rule is invalid and must be regenerated.
> Sections 1–4 of [Exercise 1](../../Ex_1/docs/project-rules.md) (banned APIs, zero div-soup, mounting and components, styling and WCAG 2.2 AA) apply unchanged.

## 5. Authentication & Channels
5.1. Every read, write and channel subscription needs a verified Firebase ID token. The author of a message comes from the token.
5.2. Channels are private (`private-room-<id>`). The two room ids are an allow-list for the routes, the channel signature and the change stream.
5.3. The server refuses `FIREBASE_AUTH_EMULATOR_HOST` in production.

## 6. Real-Time Hygiene
6.1. The route only writes. The change stream is the single path to the other readers.
6.2. One Pusher client per signed-in session. Switching rooms changes the subscription, not the socket. This replaces the `client.disconnect()` of Exercise 1 rule 7.1 in the room hook.

## 7. Configuration, Layout & Data
7.1. Configuration comes from the environment. There is no demo account and no fallback token.
7.2. The layout follows the workspace width (`@container`, 600 px). `aria-expanded` is on the toggle button.
7.3. The rooms, names and story are course fiction. No claim is made about a real person.
