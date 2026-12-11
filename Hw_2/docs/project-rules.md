# project-rules.md — Lab 5 · Homework 2 (Evidence Copilot)

> Stack: React 19 · Vite 7 · Express 5 · Zod 4 · ES2024 · plain JSX (no TypeScript).
> These rules are mandatory. Any generated code that breaks a rule is invalid and must be regenerated.
> Sections 1–4 of [Exercise 1](../../Ex_1/docs/project-rules.md) (banned APIs, zero div-soup, mounting and components, styling and WCAG 2.2 AA) apply unchanged.

## 5. WebMCP Tools
5.1. A button and its WebMCP tool call the same function. The agent can do nothing a visitor cannot.
5.2. Every tool input has one Zod schema: it checks the arguments and is published as JSON Schema. Unknown keys are refused.
5.3. Register on `document.modelContext`; remove with an `AbortSignal`. This replaces the registration part of Exercise 1 rule 7.5.

## 6. Consent & Injection Defense
6.1. Only `draftCommunityAppeal` changes the page, and only after the visitor presses "Create draft". Focus starts on "Cancel".
6.2. One confirmation at a time. An aborted call closes its question and stores nothing.
6.3. Numbers in an appeal come from the server. A caller that claims other numbers is refused.
6.4. Chat text is data: cleaned, shown as text, flagged when it looks like instructions. The flag is a hint, not the defence.

## 7. API & Data
7.1. The API is read-only. No endpoint and no tool sends, publishes or deletes anything.
7.2. All data is illustrative and labelled so on screen. No claim is made about a real person.
