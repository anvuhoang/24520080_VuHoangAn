// client/tests/AppProvider.test.jsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AppProvider, useAppDispatch, useAppState } from '../src/context/AppProvider.jsx';
import { ACTION_TYPES } from '../src/context/appReducer.js';
import ThemeToggle from '../src/components/ThemeToggle.jsx';

function StateDriver() {
  const { currentPage } = useAppState();
  const dispatch = useAppDispatch();
  return (
    <section>
      <output>Page {currentPage}</output>
      <button
        type="button"
        onClick={() => dispatch({ type: ACTION_TYPES.SET_PAGE, payload: currentPage + 1 })}
      >
        Shift Page
      </button>
    </section>
  );
}

describe('AppProvider Split Context isolation', () => {
  it('syncs document.documentElement.dataset.theme without re-rendering dispatch consumers on page shift', () => {
    const themeToggleRenders = vi.fn();

    render(
      <AppProvider>
        <ThemeToggle onRender={themeToggleRenders} />
        <StateDriver />
      </AppProvider>
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(themeToggleRenders).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Shift Page' }));
    expect(screen.getByText('Page 2')).toBeInTheDocument();
    // Split Context proof: ThemeToggle only consumes AppDispatchContext, so it NEVER re-renders on page shift
    expect(themeToggleRenders).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /switch to light theme/i }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
