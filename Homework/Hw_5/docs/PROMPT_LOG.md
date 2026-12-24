# PROMPT_LOG.md — Lab 6 · Homework 5

> AI assistant: Claude Code (VS Code extension). Dates only, no times. The prompts were written by the assistant and the files generated in batches; each row says what was really measured.

| # | Date | Block | Prompt | Result | Changes after the checks |
| - | ---- | ----- | ------ | ------ | ------------------------ |
| 1 | 2026-12-24 | 1–2 | Workspace and `scan_env_secrets` with the rules of the Exercise scanner.<br>Done when: planted secrets found, values never shown. | Accepted | Tool name and headers renamed to the homework's. |
| 2 | 2026-12-24 | 3 | `audit_wcag_route` on the accessibility tree.<br>Done when: defects of a local page are found and outside hosts refused. | Modified | Deck API `page.accessibility` does not exist (A1); host guard added (A2). |
| 3 | 2026-12-24 | 4 | `propose_a11y_patch`.<br>Done when: only deterministic fixes, written only after approval. | Modified | Model-supplied text removed (A3); skip rules (A4); parse and re-audit guard (A5). |
| 4 | 2026-12-24 | 5–6 | stdio server and the bounded agent.<br>Done when: 15 steps maximum, approval before a write. | Modified | Budget across approvals (A6); approval from annotations (A7); type errors (A8). 102 server tests (after the mutation check) and 14 agent tests pass. |
| 5 | 2026-12-24 | check | Run the agent with a real model.<br>Done when: a run on a folder with planted defects stops at the step limit or finishes, and a write waits for the answer. | Not done | No model key was available, so only the scripted-model tests ran. |
| 6 | 2026-12-24 | all | Break the source one change at a time and add tests for any change that nothing notices.<br>Done when: every change is caught. | Modified | 1 of 5 changes survived: the URL scheme check (A9); four tests added. |
