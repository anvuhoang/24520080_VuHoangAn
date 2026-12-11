# Browser verification — Lab 5 · Homework 2

Date: 2026-12-11 · Microsoft Edge (headless, `--enable-features=WebMCP,WebMCPTesting`) · `npm run dev` in `server/` and `client/`, then `npm run check:browser`.

```
msedge 158.0.4370.61
PASS  the browser has document.modelContext
PASS  the browser lists the three tools  (compareBanTimeline, draftCommunityAppeal, queryEvidenceTelemetry)
PASS  an agent reads telemetry  ({"reelId":"reel-001","fps":60,"verticalRecoilDeg":14.2,"syncOffsetMs":0,"frameDeltaMs":16.7})
PASS  an agent compares the timeline
PASS  a bad argument is refused and the agent is told why  ({"error":"Invalid arguments. reelId: reelId looks like \"reel-001\""})
PASS  a write asks the visitor first
PASS  no axe violation with the question open
PASS  Enter right away declines  ({"error":"The user declined. No draft was created."})
PASS  after "Create draft" there is one draft
PASS  invented numbers are refused without a question
PASS  hostile chat is flagged and started nothing
PASS  375px: no axe violation
PASS  375px: no sideways scrolling, targets at least 44px  (0px, 44px)
PASS  768px: no axe violation
PASS  768px: no sideways scrolling, targets at least 44px  (0px, 44px)
PASS  1440px: no axe violation
PASS  1440px: no sideways scrolling, targets at least 44px  (0px, 44px)
PASS  /llms.txt is served as text
PASS  /robots.txt is served as text
PASS  no console error or warning
```

Not covered: Lighthouse, other browsers, phones, screen readers, a real language-model agent.
