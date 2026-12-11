import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';
import { CASE, json, REELS } from './fixtures.js';

const stubApi = (reels = () => json(REELS)) => {
  const fetchMock = vi.fn(async (url) => (url === '/api/v2/case' ? json(CASE) : reels()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('App', () => {
  it('shows the clips and filters them without asking the server again', async () => {
    const fetchMock = stubApi();
    render(<App />);
    expect(await screen.findAllByRole('article')).toHaveLength(2);
    const calls = fetchMock.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: 'TanVuu' }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('1 of 2 clips')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Grand Finals' }));
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByText('No clip matches these filters.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  it('marks a reel as signed in the list', async () => {
    stubApi();
    render(<App />);
    const button = await screen.findByRole('button', { name: 'Sign appeal (2)' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ endorsements: 3 }, 201)));
    await userEvent.click(button);
    expect(await screen.findByRole('button', { name: 'Signed (3)' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the error and loads again on request', async () => {
    let broken = true;
    stubApi(() => (broken ? json({ error: 'Database is down' }, 500) : json(REELS)));
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database is down');
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByRole('article')).toHaveLength(2);
  });

  it('aborts its requests when it goes away, also under StrictMode', () => {
    const signals = [];
    vi.stubGlobal('fetch', vi.fn((_url, { signal }) => new Promise(() => signals.push(signal))));
    const view = render(
      <StrictMode>
        <App />
      </StrictMode>
    );
    view.unmount();
    expect(signals.length).toBeGreaterThanOrEqual(2);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });
});
