// apps/web/tests/router.tsx — render a tree inside a MemoryRouter at a given path (the real app gets a BrowserRouter in main.tsx).
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';

export const renderWithRouter = (ui: ReactElement, path = '/') => render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
