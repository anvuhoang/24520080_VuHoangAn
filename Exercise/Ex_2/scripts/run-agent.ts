// Exercise/Ex_2/scripts/run-agent.ts — run the agent with a real model, approving patches in the terminal.
//   AI_GATEWAY_API_KEY=… AGENT_MODEL=<provider/model of the AI Gateway> node scripts/run-agent.ts <project folder>
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { runQaAgent } from '../src/agent.ts';

const model = process.env['AGENT_MODEL'];
if (!model || !process.env['AI_GATEWAY_API_KEY']) {
  process.stderr.write('Set AGENT_MODEL (for example "anthropic/claude-sonnet-5.5") and AI_GATEWAY_API_KEY.\n');
  process.exit(1);
}

const root = resolve(process.argv[2] ?? '.');
const terminal = createInterface({ input: process.stdin, output: process.stderr });

const run = await runQaAgent('Audit this project for leaked secrets and button accessibility, and propose fixes.', {
  model,
  root,
  log: (message) => process.stderr.write(`${message}\n`),
  approve: async ({ toolName, input }) => {
    const answer = await terminal.question(`\nAllow ${toolName} with:\n${JSON.stringify(input, null, 2)}\n[y/N] `);
    return answer.trim().toLowerCase() === 'y';
  },
});
terminal.close();
process.stdout.write(`${run.text}\n\nsteps: ${run.steps}${run.stoppedByLimit ? ' (stopped by the limit)' : ''}\n`);
