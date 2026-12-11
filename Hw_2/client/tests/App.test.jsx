import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';
import App from '../src/App.jsx';
import { fakeApi, fakeModelContext } from './fakes.js';

const strict = () => {
  const api = fakeApi();
  return (
    <StrictMode>
      <App api={api} />
    </StrictMode>
  );
};
const start = async () => {
  const context = fakeModelContext();
  document.modelContext = context;
  const view = render(strict());
  await screen.findByRole('button', { name: 'Clip one' });
  return { context, view };
};
const call = (context, args) => {
  const promise = context.tools.get('draftCommunityAppeal').execute(args, { signal: new AbortController().signal });
  return promise;
};
const ARGS = { reelId: 'reel-001', statement: 'Please review this clip once more.' };

describe('the page and its tools', () => {
  it('registers each tool once under StrictMode and removes them on unmount', async () => {
    const { context, view } = await start();
    expect([...context.tools.keys()]).toHaveLength(3);
    view.unmount();
    expect(context.tools.size).toBe(0);
  });

  it('shows an agent request to the user and creates the draft only after "Create draft"', async () => {
    const { context } = await start();
    let promise;
    await act(async () => {
      promise = call(context, ARGS);
    });
    const dialog = screen.getByRole('dialog', { name: 'Create this appeal draft?' });
    expect(dialog).toHaveTextContent('a browser agent');
    expect(screen.getByText('No draft yet.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create draft' }));
    await expect(promise).resolves.toMatchObject({ staged: true });
    expect(screen.getByRole('button', { name: 'Discard draft' })).toBeInTheDocument();
  });

  it('refuses a second request while one is open, and "Cancel" leaves nothing', async () => {
    const { context } = await start();
    let first;
    let second;
    await act(async () => {
      first = call(context, ARGS);
    });
    await act(async () => {
      second = call(context, { ...ARGS, statement: 'Another statement swapped in late.' });
    });
    await expect(second).resolves.toEqual({ error: expect.stringContaining('Another confirmation') });
    expect(screen.getByRole('dialog')).toHaveTextContent('Please review this clip once more.');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await expect(first).resolves.toEqual({ error: expect.stringContaining('declined') });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('No draft yet.')).toBeInTheDocument();
  });

  it('closes the question when the agent aborts the call, and stores nothing', async () => {
    const { context } = await start();
    const controller = new AbortController();
    let promise;
    await act(async () => {
      promise = context.tools.get('draftCommunityAppeal').execute(ARGS, { signal: controller.signal });
      promise.catch(() => {});
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => controller.abort());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await expect(promise).rejects.toThrow();
    expect(screen.getByText('No draft yet.')).toBeInTheDocument();
  });

  it('asks in the same way when the user drafts by hand', async () => {
    await start();
    await userEvent.type(screen.getByLabelText('Your statement about reel-001'), 'I saw nothing unusual here.');
    await userEvent.click(screen.getByRole('button', { name: 'Draft appeal' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Requested by you');
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(await screen.findByText('Draft created.')).toBeInTheDocument();
  });

  it('shows hostile chat as flagged text and starts nothing by itself', async () => {
    await start();
    expect(await screen.findByText(/looks like instructions to an AI/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('No draft yet.')).toBeInTheDocument();
  });

  it('works without WebMCP: the console runs the same tool', async () => {
    render(strict());
    expect(screen.getByText(/This browser has no WebMCP/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Run tool' }));
    expect(await screen.findByText(/"verticalRecoilDeg": 14.2/)).toBeInTheDocument();
  });
});
