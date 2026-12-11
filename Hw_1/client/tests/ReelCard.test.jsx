import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ReelCard from '../src/components/ReelCard.jsx';
import { json, REELS } from './fixtures.js';
import { observers } from './setup.js';

const reel = REELS[0];
const renderCard = (props = {}) => render(<ReelCard reel={reel} delta={-5} onSigned={() => {}} {...props} />);
const see = (ratio) => act(() => observers.at(-1).show(ratio));

describe('ReelCard playback', () => {
  it('plays when three quarters visible, pauses below that, and disconnects on unmount', () => {
    const view = renderCard();
    expect(observers.at(-1).options).toEqual({ threshold: 0.75 });
    see(0.5);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    see(0.8);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    see(0.1);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    view.unmount();
    expect(observers.at(-1).disconnected).toBe(true);
  });

  it('stays on Play, without an unhandled rejection, when the browser blocks playback', async () => {
    // vi.fn() handles a returned rejection itself, so ask the promise whether the component handled it
    const blocked = Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    const handled = vi.spyOn(blocked, 'catch');
    HTMLMediaElement.prototype.play.mockImplementation(() => blocked);
    renderCard();
    see(1);
    await act(async () => {});
    expect(handled).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('does not autoplay with reduced motion, but plays on request', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    renderCard();
    see(1);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });

  it('is muted until the Sound button is pressed', async () => {
    renderCard();
    const video = screen.getByLabelText(/Clip A/, { selector: 'video' });
    expect(video.muted).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Sound' }));
    expect(video.muted).toBe(false);
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the frame-rate state and the difference to the server average', () => {
    renderCard();
    const hud = screen.getByRole('region', { name: 'Recoil telemetry, Clip A' });
    expect(hud).toHaveTextContent('NOMINAL');
    expect(hud).toHaveTextContent('-5.0°');
  });
});

describe('ReelCard signature', () => {
  it('sends one request for a double click and reports the new count', async () => {
    let answer;
    const fetchMock = vi.fn(() => new Promise((resolve) => (answer = resolve))); // still running at the 2nd click
    vi.stubGlobal('fetch', fetchMock);
    const onSigned = vi.fn();
    renderCard({ onSigned });
    await userEvent.dblClick(screen.getByRole('button', { name: 'Sign appeal (2)' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/v2/reels/a1/signatures', { method: 'POST' });
    await act(async () => answer(json({ endorsements: 3 }, 201)));
    expect(onSigned).toHaveBeenCalledWith('a1', 3);
    expect(screen.getByText('Signature recorded.')).toBeInTheDocument();
  });

  it('treats 409 as already signed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: 'x', endorsements: 7 }, 409)));
    const onSigned = vi.fn();
    renderCard({ onSigned });
    await userEvent.click(screen.getByRole('button', { name: 'Sign appeal (2)' }));
    expect(onSigned).toHaveBeenCalledWith('a1', 7);
    expect(screen.getByText('You had already signed this reel.')).toBeInTheDocument();
  });

  it('shows why a signature failed and lets the user try again', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: 'Too many signatures.' }, 429)));
    const onSigned = vi.fn();
    renderCard({ onSigned });
    await userEvent.click(screen.getByRole('button', { name: 'Sign appeal (2)' }));
    expect(screen.getByText('Not signed: Too many signatures.')).toBeInTheDocument();
    expect(onSigned).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sign appeal (2)' })).toHaveAttribute('aria-disabled', 'false');
  });

  it('sends nothing for a reel that is already signed', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderCard({ reel: REELS[1] });
    const button = screen.getByRole('button', { name: 'Signed (0)' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(button);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
