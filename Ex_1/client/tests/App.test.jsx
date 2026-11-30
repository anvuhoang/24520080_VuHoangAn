// client/tests/App.test.jsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../src/App.jsx';

describe('App root integration', () => {
  it('renders single <main> and <h1> with zero div/span and switches all three Lab 5 workspaces', () => {
    const { container } = render(<App />);

    expect(container.querySelectorAll('main')).toHaveLength(1);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelectorAll('div')).toHaveLength(0);
    expect(container.querySelectorAll('span')).toHaveLength(0);

    expect(screen.getByRole('heading', { level: 2, name: /Evidence Archive/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /60fps Reels/i }));
    expect(screen.getByRole('heading', { level: 2, name: /60fps Handcam POV Reels/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Real-Time & WebMCP/i }));
    expect(screen.getByRole('heading', { level: 2, name: /Real-Time Agentic Chat Workspace/i })).toBeInTheDocument();
  });
});
