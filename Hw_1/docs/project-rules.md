# project-rules.md — Lab 5 · Homework 1 (Telemetry Reels)

The rules of [Exercise 1](../../Ex_1/docs/project-rules.md) apply (React 19, plain JSX, Express 5, Mongoose 8, semantic HTML, CSS Modules with tokens, 44 px targets, no secrets in source). This homework adds:

1. A vote is one transaction: the signature and the counter change together or not at all.
2. One signature per voter and reel is enforced by a unique index in the database, not by the application.
3. The voter fingerprint is never sent to the browser. The voter id is issued and signed by the server.
4. `video.play()` is always followed by `.catch()`; the Play button follows the video's own `play`/`pause` events.
5. Nothing moves by itself when the system asks for reduced motion.
6. All case data, numbers and videos are illustrative and labelled so on screen. No claim is made about a real person.
