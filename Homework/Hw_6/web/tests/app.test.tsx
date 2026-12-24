// Homework/Hw_6/web/tests/app.test.tsx — the screen, with a scripted event source and a fake fetch.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { State } from '@hw6/contracts/api';
import { CLUB } from '@hw6/contracts/football';
import App from '../src/App.tsx';
import { describeGap } from '../src/StandingsCard.tsx';
import type { Source } from '../src/useLiveState.ts';

const row = (team: string, points: number, goalsFor = 0, goalsAgainst = 0) => ({ team, played: 10, points, goalsFor, goalsAgainst });
const matchOf = (id: number, date: string, goalsFor: number, goalsAgainst: number) => ({ id, date, opponent: 'Lowmoor', home: true, goalsFor, goalsAgainst });
const STATE: State = {
  matches: [matchOf(1, '2026-03-01', 2, 0), matchOf(2, '2026-03-08', 0, 1), matchOf(3, '2026-03-15', 0, 2)],
  standings: [row('Riverside', 40), row('Harbor Town', 30), row(CLUB, 20), row('Eastbridge', 15), row('Lowmoor', 5)],
  reactions: [{ id: 1, matchId: 3, author: 'Lan', text: 'We go again.', emoji: '🙏', createdAt: '2026-03-15T20:00:00.000Z' }],
};

function fakeSource() {
  const source: Source & { closed: boolean; push(data: unknown): void } = {
    onmessage: null,
    onopen: null,
    onerror: null,
    closed: false,
    close() {
      this.closed = true;
    },
    push(data) {
      act(() => source.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) } as MessageEvent<string>));
    },
  };
  return source;
}

afterEach(() => vi.restoreAllMocks());

describe('App', () => {
  it('shows a loading line, then the numbers once the stream delivers a state', () => {
    const source = fakeSource();
    render(<App open={() => source} />);
    expect(screen.getByText(/Loading the latest numbers/)).toBeInTheDocument();
    source.push(STATE);
    expect(screen.getByRole('heading', { name: 'Consecutive defeats' })).toBeInTheDocument();
    expect(screen.getByText('Latest results, newest first: L L W', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('2 defeats in a row')).toBeInTheDocument();
  });

  it('updates the streak when a new state arrives, without a new request', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const source = fakeSource();
    render(<App open={() => source} />);
    source.push(STATE);
    source.push({ ...STATE, matches: [...STATE.matches, matchOf(4, '2026-03-22', 1, 3)] });
    expect(screen.getByText('3 defeats in a row')).toBeInTheDocument();
    source.push({ ...STATE, matches: [...STATE.matches, matchOf(4, '2026-03-22', 1, 3), matchOf(5, '2026-03-29', 2, 1)] });
    expect(screen.getByText('No current losing streak')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('says "1 defeat in a row" in the singular', () => {
    const source = fakeSource();
    render(<App open={() => source} />);
    source.push({ ...STATE, matches: [matchOf(1, '2026-03-01', 0, 1)] });
    expect(screen.getByText('1 defeat in a row')).toBeInTheDocument();
  });

  it('ignores a message that breaks the contract, and keeps the last good state', () => {
    const source = fakeSource();
    render(<App open={() => source} />);
    source.push(STATE);
    source.push({ matches: 'nope' });
    source.push('{not json');
    expect(screen.getByText('2 defeats in a row')).toBeInTheDocument();
  });

  it('shows the connection, and closes the source when it unmounts', () => {
    const source = fakeSource();
    const { unmount } = render(<App open={() => source} />);
    expect(screen.getByText('Connecting…')).toBeInTheDocument();
    act(() => source.onopen?.(new Event('open')));
    expect(screen.getByText('Live')).toBeInTheDocument();
    act(() => source.onerror?.(new Event('error')));
    expect(screen.getByText(/Offline/)).toBeInTheDocument();
    expect(source.closed).toBe(false);
    unmount();
    expect(source.closed).toBe(true);
  });

  it('opens one source, however often it renders', () => {
    const open = vi.fn(fakeSource);
    const { rerender } = render(<App open={open} />);
    rerender(<App open={open} />);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('shows the standings with the club marked by text, and the gap to the second-from-bottom team', () => {
    const source = fakeSource();
    render(<App open={() => source} />);
    source.push(STATE);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(6);
    expect(within(table).getByRole('rowheader', { name: CLUB })).toBeInTheDocument();
    expect(screen.getByText(`5 points above Eastbridge, second from the bottom.`)).toBeInTheDocument();
  });

  it('shows the fan reactions of the latest match only', () => {
    const source = fakeSource();
    render(<App open={() => source} />);
    source.push({ ...STATE, reactions: [...STATE.reactions, { id: 2, matchId: 1, author: 'Old', text: 'Old news.', emoji: '😂', createdAt: '2026-03-01T20:00:00.000Z' }] });
    expect(screen.getByText('We go again.')).toBeInTheDocument();
    expect(screen.queryByText('Old news.')).not.toBeInTheDocument();
  });

  it('renders a script in a reaction as text', () => {
    const source = fakeSource();
    render(<App open={() => source} />);
    source.push({ ...STATE, reactions: [{ ...STATE.reactions[0]!, text: '<img src=x onerror=alert(1)>' }] });
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('describeGap', () => {
  it('covers every case', () => {
    expect(describeGap(null)).toMatch(/too small/);
    expect(describeGap({ rival: 'X', delta: 0, position: 4, isRival: false })).toBe('Level on points with X, second from the bottom.');
    expect(describeGap({ rival: 'X', delta: 1, position: 3, isRival: false })).toBe('1 point above X, second from the bottom.');
    expect(describeGap({ rival: 'X', delta: -4, position: 6, isRival: false })).toBe('4 points below X, second from the bottom.');
    expect(describeGap({ rival: CLUB, delta: 0, position: 5, isRival: true })).toBe(`${CLUB} is second from the bottom.`);
  });
});

describe('the reaction form', () => {
  async function ready() {
    const source = fakeSource();
    const user = userEvent.setup();
    render(<App open={() => source} />);
    source.push(STATE);
    return user;
  }
  const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it('shows each error next to its field, linked with aria-describedby, and sends nothing', async () => {
    const fetchSpy = answer(201, {});
    vi.stubGlobal('fetch', fetchSpy);
    const user = await ready();
    await user.click(screen.getByRole('button', { name: 'Post reaction' }));
    const name = screen.getByRole('textbox', { name: 'Your name' });
    expect(name).toHaveAccessibleDescription('Enter your name.');
    expect(name).toBeInvalid();
    expect(screen.getByRole('textbox', { name: /Your reaction/ })).toHaveAccessibleDescription('Write something.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends the reaction for the latest match, then clears the form', async () => {
    const fetchSpy = answer(201, { id: 2, matchId: 3, author: 'Ân', text: 'Proud.', emoji: '😢', createdAt: '2026-03-16T10:00:00.000Z' });
    vi.stubGlobal('fetch', fetchSpy);
    const user = await ready();
    await user.type(screen.getByRole('textbox', { name: 'Your name' }), 'Ân');
    await user.click(screen.getByRole('radio', { name: 'Sad' }));
    await user.type(screen.getByRole('textbox', { name: /Your reaction/ }), 'Proud.');
    await user.click(screen.getByRole('button', { name: 'Post reaction' }));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/reactions');
    expect(JSON.parse(String(init.body))).toEqual({ matchId: 3, author: 'Ân', text: 'Proud.', emoji: '😢' });
    expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue('');
  });

  it('shows the server message when the send fails, and keeps what was typed', async () => {
    vi.stubGlobal('fetch', answer(404, { error: 'There is no such match.' }));
    const user = await ready();
    await user.type(screen.getByRole('textbox', { name: 'Your name' }), 'Ân');
    await user.type(screen.getByRole('textbox', { name: /Your reaction/ }), 'Hi');
    await user.click(screen.getByRole('button', { name: 'Post reaction' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There is no such match.');
    expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue('Ân');
  });

  it('counts the characters', async () => {
    const user = await ready();
    await user.type(screen.getByRole('textbox', { name: /Your reaction/ }), 'abc');
    expect(screen.getByText('Your reaction (3/140)')).toBeInTheDocument();
  });
});
