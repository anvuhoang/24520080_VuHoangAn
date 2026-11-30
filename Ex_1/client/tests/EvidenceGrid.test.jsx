// client/tests/EvidenceGrid.test.jsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AppProvider } from '../src/context/AppProvider.jsx';
import EvidenceGrid from '../src/components/EvidenceGrid.jsx';

describe('EvidenceGrid', () => {
  it('renders semantic cards with zero <div> or <span> and filters/paginates cleanly', () => {
    const { container } = render(
      <AppProvider>
        <EvidenceGrid />
      </AppProvider>
    );

    expect(container.querySelectorAll('div')).toHaveLength(0);
    expect(container.querySelectorAll('span')).toHaveLength(0);
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Himass' }));
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });
});
