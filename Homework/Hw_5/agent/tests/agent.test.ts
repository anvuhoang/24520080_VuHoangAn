// Homework/Hw_5/agent/tests/agent.test.ts — the bounds of the agent, with a scripted model (no API key, no network).
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MockLanguageModelV4 } from 'ai/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_STEPS, MUTATING_TOOL, approvalMap, runQaAgent } from '../src/agent.ts';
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

const FIX = { file: 'src/Bad.tsx' };
const routeAuditor = async (url: string) => ({ url, title: 'T', lang: 'en', violations: [{ rule: 'unnamed-button', message: 'A button has no accessible name.' }] });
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
    const model = scripted(callTool('scan_env_secrets', { dir: 'src' }, 'loop'));
    const run = await runQaAgent('audit', { model, root, approve: async () => false });
    expect(model.doGenerateCalls).toHaveLength(15);
    expect(run.steps).toBe(15);
    expect(run.stoppedByLimit).toBe(true);
  });

  it('counts the steps across approval pauses: approving again and again cannot extend the run', async () => {
    let id = 0;
    const model = new MockLanguageModelV4({ doGenerate: async () => callTool(MUTATING_TOOL, { file: 'src/Nope.tsx' }, `p${id++}`) });
    const approve = vi.fn(async () => true);
    const run = await runQaAgent('fix', { model, root, approve, maxSteps: 4 });
    expect(model.doGenerateCalls).toHaveLength(4);
    expect(run.stoppedByLimit).toBe(true);
    expect(approve.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('gives the model only the steps that are left after an approval, not a fresh budget', async () => {
    const model = scripted(callTool(MUTATING_TOOL, FIX, 'p1'), callTool('scan_env_secrets', { dir: 'src' }, 'loop'));
    const run = await runQaAgent('fix', { model, root, approve: async () => true, maxSteps: 3 });
    expect(model.doGenerateCalls).toHaveLength(3);
    expect(run.steps).toBe(3);
  });
});

describe('human approval for propose_a11y_patch', () => {
  it('does not touch the file before the answer, and writes it after "yes"', async () => {
    const model = scripted(callTool(MUTATING_TOOL, FIX, 'p1'), say('patched'));
    let seenBeforeAnswer = '';
    const approve = vi.fn(async () => {
      seenBeforeAnswer = await source();
      return true;
    });
    const run = await runQaAgent('fix', { model, root, approve });
    expect(approve).toHaveBeenCalledTimes(1);
    expect(seenBeforeAnswer).toBe(BAD_COMPONENT);
    expect(await source()).toContain('<button type="button" className="post__option"');
    expect(run.approvals).toHaveLength(1);
    expect(run.approvals[0]).toMatchObject({ toolName: MUTATING_TOOL, input: FIX, approved: true });
    expect(run.text).toBe('patched');
    expect(run.stoppedByLimit).toBe(false);
  });

  it('writes nothing after "no", and the model is told it was refused', async () => {
    const model = scripted(callTool(MUTATING_TOOL, FIX, 'p1'), say('left as it is'));
    const run = await runQaAgent('fix', { model, root, approve: async () => false });
    expect(await source()).toBe(BAD_COMPONENT);
    expect(run.approvals[0]?.approved).toBe(false);
    expect(run.text).toBe('left as it is');
    expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toMatch(/denied|refused|not approved/i);
  });

  it('shows the person the diff of what the call would write, before they answer', async () => {
    const model = scripted(callTool(MUTATING_TOOL, FIX, 'p1'), say('done'));
    const approve = vi.fn(async (_request: { preview?: string }) => false);
    await runQaAgent('fix', { model, root, approve });
    const preview = approve.mock.calls[0]![0].preview ?? '';
    expect(preview).toContain('--- a/src/Bad.tsx');
    expect(preview).toMatch(/^-.*<div className="post__option"/m);
    expect(preview).toMatch(/^\+.*<button type="button" className="post__option"/m);
    expect(await source()).toBe(BAD_COMPONENT);
  });

  it('says so when there is nothing to show, and when the file cannot be repaired', async () => {
    const approve = vi.fn(async (_request: { preview?: string }) => false);
    await runQaAgent('fix', { model: scripted(callTool(MUTATING_TOOL, { file: '../outside.tsx' }, 'p1'), say('x')), root, approve });
    expect(approve.mock.calls[0]![0].preview).toMatch(/cannot be shown/);
  });

  it('asks again for a second call: an approval is for one call only', async () => {
    const model = scripted(callTool(MUTATING_TOOL, FIX, 'p1'), callTool(MUTATING_TOOL, FIX, 'p2'), say('done'));
    const approve = vi.fn(async () => true);
    await runQaAgent('fix', { model, root, approve });
    expect(approve).toHaveBeenCalledTimes(2);
  });
});

describe('the read-only tools', () => {
  it('run without asking, and their result goes to the model', async () => {
    const model = scripted(callTool('scan_env_secrets', { dir: 'src' }, 'a1'), say('report'));
    const approve = vi.fn(async () => true);
    await runQaAgent('audit', { model, root, approve });
    expect(approve).not.toHaveBeenCalled();
    expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain('scan_env_secrets: clean');
  });

  it('include the audit of a page, with its violations given to the model', async () => {
    const model = scripted(callTool('audit_wcag_route', { url: 'http://localhost:5173/' }, 'a1'), say('report'));
    const approve = vi.fn(async () => true);
    await runQaAgent('audit', { model, root, approve, routeAuditor });
    expect(approve).not.toHaveBeenCalled();
    expect(JSON.stringify(model.doGenerateCalls[1]?.prompt)).toContain('unnamed-button');
  });

  it('offers exactly the three tools of the server to the model', async () => {
    const model = scripted(say('nothing to do'));
    await runQaAgent('audit', { model, root, approve: async () => false });
    expect(model.doGenerateCalls[0]?.tools?.map((t) => t.name).sort()).toEqual(['audit_wcag_route', 'propose_a11y_patch', 'scan_env_secrets']);
  });
});

describe('approvalMap', () => {
  it('names propose_a11y_patch, and only it, for the real server', () => {
    const map = approvalMap([
      { name: 'scan_env_secrets', annotations: { readOnlyHint: true } },
      { name: 'audit_wcag_route', annotations: { readOnlyHint: true } },
      { name: 'propose_a11y_patch', annotations: { readOnlyHint: false } },
    ]);
    expect(map).toEqual({ propose_a11y_patch: 'user-approval' });
  });

  it('gates a tool that says nothing about itself, or says it is not read-only (a new tool cannot slip through)', () => {
    const map = approvalMap([{ name: 'delete_everything' }, { name: 'write_file', annotations: { readOnlyHint: false } }, { name: 'look', annotations: { readOnlyHint: true } }]);
    expect(Object.keys(map).sort()).toEqual(['delete_everything', 'propose_a11y_patch', 'write_file']);
  });
});
