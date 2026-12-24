# project-rules.md — Lab 6 · Homework 2

The rules the code was written against (deck slides 20 and 31, rubric, `AGENTS.md`).

- Server: `@modelcontextprotocol/server` v2, `registerTool`, Zod input and output schemas, three tools, `readOnlyHint` set on each (`true`, `true`, `false`).
- Transport: stdio; stdout carries only JSON-RPC, every log goes to stderr. No HTTP transport; if one is added it must check `Origin` against 127.0.0.1.
- Agent: `ToolLoopAgent`, `stopWhen: isStepCount(15)`, `toolApproval: { propose_a11y_patch: 'user-approval' }`. No loop without a limit. No writing tool without a person's answer.
- A mutating tool takes no free text from the model; a person sees what would change before it changes.
- Page audits only reach local hosts.
- No secret in source; secret values never returned by a tool; no `.env` committed; no `herokuapp.com`.
- TypeScript strict, no `any`; a test that fails because of the bug before each fix.
