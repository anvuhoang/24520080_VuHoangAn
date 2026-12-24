// apps/web/tests/observability.test.tsx — Sentry stays off without a DSN, reports Web Vitals and render errors with one, and the
// error boundary keeps the page usable.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../src/ErrorBoundary.tsx';
import { readWebConfig } from '../src/env.ts';
import { captureError, initObservability, type SentryLike, type Vitals } from '../src/observability.ts';

function fakes() {
  const sentry = { init: vi.fn(), browserTracingIntegration: vi.fn(() => 'tracing'), setMeasurement: vi.fn(), captureException: vi.fn() } satisfies SentryLike;
  const reports: Record<string, (metric: { value: number }) => void> = {};
  const vitals = {
    onLCP: (cb) => void (reports['lcp'] = cb as never),
    onINP: (cb) => void (reports['inp'] = cb as never),
    onCLS: (cb) => void (reports['cls'] = cb as never),
  } satisfies Vitals;
  return { sentry, vitals, reports };
}

describe('configuration', () => {
  it('is off without a DSN and off for a value that is not a URL', () => {
    expect(readWebConfig({}).sentry).toBeNull();
    expect(readWebConfig({ VITE_SENTRY_DSN: 'not a url' }).sentry).toBeNull();
    expect(readWebConfig({ VITE_SENTRY_DSN: 'https://abc@o1.ingest.sentry.io/2' }).sentry).toEqual({ dsn: 'https://abc@o1.ingest.sentry.io/2', environment: 'production' });
  });
});

describe('initObservability', () => {
  it('starts Sentry with tracing, no PII, and trace headers only to our own origin', () => {
    const { sentry, vitals } = fakes();
    initObservability({ dsn: 'https://abc@o1.ingest.sentry.io/2', environment: 'test' }, 'https://hub.test', sentry, vitals);
    const options = sentry.init.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(options).toMatchObject({ dsn: 'https://abc@o1.ingest.sentry.io/2', environment: 'test', sendDefaultPii: false, tracesSampleRate: 0.2, integrations: ['tracing'] });
    expect(options['tracePropagationTargets']).toEqual(['https://hub.test', /^\/api\//]);
  });

  it('sends LCP and INP in milliseconds and CLS without a unit', () => {
    const { sentry, vitals, reports } = fakes();
    initObservability({ dsn: 'https://abc@o1.ingest.sentry.io/2', environment: 'test' }, 'https://hub.test', sentry, vitals);
    reports['lcp']?.({ value: 1800 });
    reports['inp']?.({ value: 120 });
    reports['cls']?.({ value: 0.02 });
    expect(sentry.setMeasurement.mock.calls).toEqual([['lcp', 1800, 'millisecond'], ['inp', 120, 'millisecond'], ['cls', 0.02, '']]);
  });

  it('captureError reaches Sentry with the component stack once started', () => {
    const { sentry, vitals } = fakes();
    initObservability({ dsn: 'https://abc@o1.ingest.sentry.io/2', environment: 'test' }, 'https://hub.test', sentry, vitals);
    const error = new Error('boom');
    expect(captureError(error, '\n at Page')).toBe(true);
    expect(sentry.captureException).toHaveBeenCalledWith(error, { contexts: { react: { componentStack: '\n at Page' } } });
  });
});

describe('ErrorBoundary', () => {
  function Bomb(): never {
    throw new Error('render failed');
  }

  it('shows a message with a way out, reports the error once, and does not leak the message to the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onError = vi.fn();
    render(
      <ErrorBoundary onError={onError}>
        <Bomb />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('alert')).not.toHaveTextContent('render failed');
    expect(onError).toHaveBeenCalledOnce();
    expect((onError.mock.calls[0]?.[0] as Error).message).toBe('render failed');
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument();
    await userEvent.setup().tab();
  });

  it('renders its children when nothing fails', () => {
    render(
      <ErrorBoundary>
        <p>fine</p>
      </ErrorBoundary>
    );
    expect(screen.getByText('fine')).toBeInTheDocument();
  });
});
