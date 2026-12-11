# project-rules.md — Lab 5 · Homework 1 (Telemetry Reels)

> Stack: React 19 · Vite 7 · Express 5 · Mongoose 8 · ES2024 · plain JSX (no TypeScript).
> These rules are mandatory. Any generated code that breaks a rule is invalid and must be regenerated.
> Sections 1–4 of [Exercise 1](../../Ex_1/docs/project-rules.md) (banned APIs, zero div-soup, mounting and components, styling and WCAG 2.2 AA) apply unchanged.

## 5. Signatures & Database
5.1. A vote is one transaction: the signature and the counter change together or not at all.
5.2. One signature per voter and reel is enforced by a unique index in the database, not by the application.
5.3. The voter fingerprint is never sent to the browser. The voter id is issued and signed by the server.

## 6. Playback & Motion
6.1. `video.play()` is always followed by `.catch()`; the Play button follows the video's own `play`/`pause` events.
6.2. Nothing moves by itself when the system asks for reduced motion.

## 7. Honest Data
7.1. All case data, numbers and videos are illustrative and labelled so on screen. No claim is made about a real person.
