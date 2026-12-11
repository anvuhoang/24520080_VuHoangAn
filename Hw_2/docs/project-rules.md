# project-rules.md — Lab 5 · Homework 2 (Evidence Copilot)

The rules of [Exercise 1](../../Ex_1/docs/project-rules.md) apply (React 19, plain JSX, Express 5, semantic HTML, CSS Modules with tokens, 44 px targets, no secrets in source). This homework adds:

1. A button and its WebMCP tool call the same function. The agent can do nothing a visitor cannot.
2. Every tool input has one Zod schema: it checks the arguments and is published as JSON Schema. Unknown keys are refused.
3. Only `draftCommunityAppeal` changes the page, and only after the visitor presses "Create draft". Focus starts on "Cancel".
4. One confirmation at a time. An aborted call closes its question and stores nothing.
5. Numbers in an appeal come from the server. A caller that claims other numbers is refused.
6. Chat text is data: cleaned, shown as text, flagged when it looks like instructions. The flag is a hint, not the defence.
7. The API is read-only. No endpoint and no tool sends, publishes or deletes anything.
8. All data is illustrative and labelled so on screen. No claim is made about a real person.
