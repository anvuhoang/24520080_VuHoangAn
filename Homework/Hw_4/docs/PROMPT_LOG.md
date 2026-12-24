# PROMPT_LOG.md — Lab 6 · Homework 4

> AI assistant: Claude Code (VS Code extension). Dates only, no times. Prompts were written by the assistant; files were generated in batches.

| # | Date | Block | Prompt | Result | Changes after the checks |
| - | ---- | ----- | ------ | ------ | ------------------------ |
| 1 | 2026-12-24 | 1–2 | Replace the S3 presigned PUT of the Exercise with Cloudinary signed upload, as in the deck, from the official signing rules.<br>Done when: the documented signature vectors pass. | Modified | The deck code signs only `timestamp` and `folder` (B1, B2); the path moved into a signed `public_id`. |
| 2 | 2026-12-24 | 3 | Post creation from `publicId`, verified through the Admin API.<br>Done when: foreign id, oversize and wrong format are refused. | Modified | Size cannot be capped by signed parameters (B3); duplicate `publicId` gave a 500 until mapped to 409. |
| 3 | 2026-12-24 | 4 | Optimistic pending card with progress, Cancel, Retry.<br>Done when: the card is visible at once and no duplicate appears when Pusher delivers the post. | Modified | A double click published twice (B4); fake ids collided across concurrent uploads in the tests. |
| 4 | 2026-12-24 | 5 | Cloudinary double for the end-to-end run, with its own SHA-1 and age check.<br>Done when: tampering is refused. | Modified | `secure_url` schema demanded https while the local double speaks http (B5). 8 tests pass. |
| 5 | 2026-12-24 | check | Run the code against the real Atlas, Cloudinary and Pusher accounts of the owner.<br>Done when: indexes, signature, refusals and an event are seen on the real services. | Modified | Atlas passed; Cloudinary signature and refusals passed, upload refused for a missing key permission; Pusher key refused (B8). Results are in the README. |
| 6 | 2026-12-24 | all | Break the source one change at a time and add tests for any change that nothing notices.<br>Done when: every change is caught. | Modified | 1 of 6 changes survived: the name-length cap (B9); a test added. |
| 7 | 2026-12-25 | check | Re-run the real Cloudinary and Pusher checks after the keys were fixed; deploy on Render (API web service + static site with a rewrite).<br>Done when: a real upload and a real event pass, and the live site reads the feed. | Modified | Upload/look-up/delete and a Pusher event pass. Deploy: API refused to start without `CLIENT_ORIGIN`, Atlas refused an unencoded `@`, the rewrite pointed at an example host; fixed. Live sign-in still needs the Firebase web settings. |
