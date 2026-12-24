# Lab 6 — Media social feed, upload pipeline and a web-dev MCP agent (UIT)

**Student:** Vũ Hoàng Ân (24520080) · **Course:** Web programming, University of Information Technology, VNUHCM · **Branch:** `lab-6`

| Folder | Content |
| ------ | ------- |
| [`Exercise/`](Exercise) | The Lab 6 exercises (Ex_0 … Ex_3): how to run them, and their documents |
| [`Homework/Hw_4/`](Homework/Hw_4) | Evidence feed with Cloudinary signed direct upload (React 19, Express 5) |
| [`Homework/Hw_5/`](Homework/Hw_5) | Web-dev MCP server with three tools and a bounded QA agent |
| [`Homework/Hw_6/`](Homework/Hw_6) | Man Dan FC live losing-streak tracker (Sentry, CI, Lighthouse) |
| [`Mini_Project/`](Mini_Project) | S3T Pulse: verified evidence, Handcam reels with a telemetry HUD, dossiers with a live petition, the Man Dan FC tracker, WebMCP and MCP agents |

Each folder with a `package.json` is its own workspace with its own `npm run verify`; CI runs all of them.

[`AGENTS.md`](AGENTS.md) (rules for coding agents) and [`.github/workflows/ci.yml`](.github/workflows/ci.yml) are at the root because agents and GitHub look for them there. The failure audit of the exercises is in [`Exercise/docs/AI_FAILURE_AUDIT.md`](Exercise/docs/AI_FAILURE_AUDIT.md).
