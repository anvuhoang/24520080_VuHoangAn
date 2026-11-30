// client/tests/ChatWorkspace.test.jsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AppProvider } from '../src/context/AppProvider.jsx';
import ChatWorkspace from '../src/components/ChatWorkspace.jsx';

describe('ChatWorkspace', () => {
  it('toggles room drawer aria-expanded, switches rooms, and sends messages with zero div-soup', async () => {
    const { container } = render(
      <AppProvider>
        <ChatWorkspace />
      </AppProvider>
    );

    expect(container.querySelectorAll('div')).toHaveLength(0);
    expect(container.querySelectorAll('span')).toHaveLength(0);

    const toggle = screen.getByRole('button', { name: 'Rooms' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const input = screen.getByLabelText('Appeal or tactical message');
    fireEvent.change(input, { target: { value: 'Verify 60fps POV' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Verify 60fps POV')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hẹn Hò Nhưng Không Yêu/i }));
    expect(screen.getByText(/No messages in hen-ho-tactical yet/i)).toBeInTheDocument();
  });
});
