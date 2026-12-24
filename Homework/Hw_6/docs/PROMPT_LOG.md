# PROMPT_LOG.md — Lab 6 · Homework 6

> AI assistant: Claude Code (VS Code extension). Dates only, no times. Prompts were written by the assistant; files were generated in batches.

| # | Date | Block | Prompt | Result | Changes after the checks |
| - | ---- | ----- | ------ | ------ | ------------------------ |
| 1 | 2026-12-24 | 1 | Pure rules for a losing streak and the gap to the team second from the bottom, with edge-case tests.<br>Done when: order of input, draws, same-day matches and a tiny table are tested. | Modified | One test expectation was wrong (C1). |
| 2 | 2026-12-24 | 2 | Express 5 API with a live stream and a guarded endpoint to record results.<br>Done when: 401, 503, 400, 404, 413 and the stream are tested over HTTP. | Modified | A test assumed the wrong team second from the bottom (C1). |
| 3 | 2026-12-24 | 3–4 | React 19 page and Sentry with Web Vitals.<br>Done when: no DSN means no call. | Modified | The event-source hook would have reopened the stream on every render with an inline default (C2). |
| 4 | 2026-12-24 | 5 | Playwright against the built app.<br>Done when: a result recorded by the API appears in two browsers with no reload. | Modified | The first run failed because of date order in the tests (C3). |
| 5 | 2026-12-24 | 6 | Lighthouse and CI.<br>Done when: accessibility at least 95. | Modified | Performance was 0.70 until Sentry was lazy-loaded and responses compressed (C4). |
| 6 | 2026-12-24 | deploy | Deploy to Render and measure the live URL.<br>Done when: the page answers and Lighthouse accessibility is at least 95. | Accepted | Live at https://man-dan-fc-tracker.onrender.com/; Lighthouse accessibility 100, performance 98. |
| 7 | 2026-12-24 | CI | First run of the workflow on GitHub.<br>Done when: all projects run. | Modified | The workflow file did not parse (C6). |
