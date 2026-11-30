// client/tests/ReelCard.test.jsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReelCard from '../src/components/ReelCard.jsx';

describe('ReelCard IntersectionObserver & playback lifecycle', () => {
  let observeMock;
  let disconnectMock;
  let observerCallback;

  beforeEach(() => {
    observeMock = vi.fn();
    disconnectMock = vi.fn();
    globalThis.IntersectionObserver = vi.fn(function (cb) {
      observerCallback = cb;
      return { observe: observeMock, disconnect: disconnectMock };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('plays on intersection, catches autoplay rejection safely, pauses offscreen, and disconnects on unmount', async () => {
    const clip = {
      _id: 'r-1',
      title: 'Himass POV',
      playerTag: 'Himass',
      fps: 60,
      verticalRecoilDeg: 14.2,
      syncOffsetMs: 0,
      endorsements: 5
    };

    const { unmount } = render(<ReelCard clip={clip} />);
    const video = document.querySelector('video');
    const playSpy = vi.spyOn(video, 'play').mockRejectedValueOnce(new Error('Autoplay blocked'));
    const pauseSpy = vi.spyOn(video, 'pause').mockImplementation(() => {});

    expect(observeMock).toHaveBeenCalledTimes(1);

    // Intersecting -> triggers play() and safely catches rejection
    observerCallback([{ isIntersecting: true }]);
    await Promise.resolve();
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Offscreen -> triggers pause()
    observerCallback([{ isIntersecting: false }]);
    expect(pauseSpy).toHaveBeenCalledTimes(1);

    // Accessible playback toggle button
    const toggleBtn = screen.getByRole('button', { name: 'Toggle reel playback' });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    vi.spyOn(video, 'play').mockResolvedValueOnce(undefined);
    fireEvent.click(toggleBtn);
    await waitFor(() => {
      expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    });

    unmount();
    expect(disconnectMock).toHaveBeenCalledTimes(1);
  });
});
