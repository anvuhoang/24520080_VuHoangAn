// Exercise/Ex_2/tests/agent.test.ts — the bounds of the agent, with a scripted model (no API key, no network).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_STEPS, runQaAgent } from '../src/agent.ts';
import { BAD_COMPONENT, makeProject, removeProject } from './fixtures.ts';

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };
const callTool = (toolName: string, input: object, id: string) => ({
  content: [{ type: 'tool-call' as const, toolCallId: id, toolName, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls' as const, raw: 'tool_use' },
  usage,
  warnings: [],
});
const say = (text: string) => ({ content: [{ type: 'text' as const, text }], finishReason: { unified: 'stop' as const, raw: 'end' }, usage, warnings: [] });

// A model that answers from a script; after the script it repeats the last entry for ever
function scripted(...script: Array<ReturnType<typeof callTool> | ReturnType<typeof say>>) {
  let n = 0;
  return new MockLanguageModelV4({ doGenerate: async () => script[Math.min(n++, script.length - 1)]! });
}

const PATCH = { file: 'src/Bad.tsx', find: '<img src="a.png" />', replace: '<img src="a.png" alt="" />' };
let root: string;
beforeEach(async () => {
  root = await makeProject({ 'src/Bad.tsx': BAD_COMPONENT });
});
afterEach(async () => {
  await removeProject(root);
});

const source = () => readFile(join(root, 'src/Bad.tsx'), 'utf8');

describe('the step limit', () => {
  it('is 15 by default', () => {
    expect(MAX_STEPS).toBe(15);
  });

  it('stops a model that calls a tool for ever after exactly 15 steps', async () => {
    const model = scripted(callTool('audit_wcag_buttons', { dir: 'src' }, 'loop'));
    const run = await runQaAgent('audit', { model, root, approve: async () => false });
    expect(model.doGenerateCalls).toHaveLength(15);
    expect(run.steps).toBe(15);
    expect(run.stoppedByLimit).toBe(true);
  });

  it('counts the steps across approval pauses: approving again and again cannot extend the run', async () => {
    let id = 0;
    const model = new MockLanguageModelV4({ doGenerate: async () => callTool('applyPatch', { file: 'src/Bad.tsx', find: 'not there', replace: 'x' }, `p${id++}`) });
    const approve = vi.fn(async () => true);
    const run = await runQaAgent('fix', { model, root, approve, maxSteps: 4 });
    expect(model.doGenerateCalls).toHaveLength(4);
    expect(run.stoppedByLimit).toBe(true);
    expect(approve.mock.calls.length).toBeLessThanOrEqual(3);
  });
});

describe('the step limit after an approval', () => {
  it('gives the model only the steps that are left, not a fresh budget', async () => {
    // one write that needs approval, then a model that audits for ever
    const model = scripted(callTool('applyPatch', PATCH, 'p1'), callTool('audit_wcag_buttons', { dir: 'src' }, 'loop'));
    const run = await runQaAgent('fix', { model, root, approve: async () => true, maxSteps: 3 });
    expect(model.doGenerateCalls).toHaveLength(3);
    expect(run.steps).toBe(3);
  });
});

describe('human approval for the mutating tool', () => {
  it('does not touch the file before the answer, and writes it after "yes"', async () => {
    const model = scripted(callTool('applyPatch', PATCH, 'p1'), say('patched'));
    let seenBeforeAnswer = '';
    const approve = vi.fn(async () => {
      seenBeforeAnswer = await source();
      return true;
    });
    const run = await runQaAgent('fix', { model, root, approve });
    expect(approve).toHaveBeenCalledWith({ toolName: 'applyPatch', input: PATCH });
    expect(seenBeforeAnswer).toBe(BAD_COMPONENT);
    expect(await source()).toContain('<img src="a.png" alt="" />');
    expect(run.approvals).toEqual([{ toolName: 'applyPatch', input: PATCH, approved: true }]);
    expect(run.text).toBe('patched');
    expect(run.stoppedByLimit).toBe(false);
  });

  it('writes nothing after "no"', async () => {
    const model = scripted(callTool('applyPatch', PATCH, 'p1'), say('left as it is'));
    const run = await runQaAgent('fix', { model, root, approve: async () => false });
    expect(await source()).toBe(BAD_COMPONENT);
    expect(run.approvals[0]?.approved).toBe(false);
    expect(run.text).toBe('left as it is');
  });

  it('runs the read-only MCP tools without asking, and gives their result to the model', async () => {
    const model = scripted(callTool('audit_wcag_buttons', { dir: 'src' }, 'a1'), say('report'));
    const approve = vi.fn(async () => true);
    await runQaAgent('audit', { model, root, approve });
    expect(approve).not.toHaveBeenCalled();
    const secondPrompt = JSON.stringify(model.doGenerateCalls[1]?.prompt);
    expect(secondPrompt).toContain('clickable-non-button');
    expect(secondPrompt).toContain('unnamed-button');
  });

  it('offers exactly three tools to the model', async () => {
    const model = scripted(say('nothing to do'));
    await runQaAgent('audit', { model, root, approve: async () => false });
    expect(model.doGenerateCalls[0]?.tools?.map((t) => t.name).sort()).toEqual(['applyPatch', 'audit_wcag_buttons', 'check_env_leaks']);
  });
});
