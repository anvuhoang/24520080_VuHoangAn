// Homework/Hw_6/web/tests/observability.test.ts — Sentry is configured as the brief says, and is a no-op without a DSN.
import { describe, expect, it, vi } from 'vitest';
import type { Metric } from 'web-vitals';
import { readWebEnv } from '../src/env.ts';
import { initObservability, type SentryLike, type Vitals } from '../src/observability.ts';

function doubles() {
  const sentry = { init: vi.fn(), browserTracingIntegration: vi.fn(() => ({ name: 'BrowserTracing' })), setMeasurement: vi.fn() } satisfies SentryLike;
  const reporters: Record<string, (metric: Metric) => void> = {};
  const vitals: Vitals = { onLCP: (r) => (reporters['lcp'] = r), onINP: (r) => (reporters['inp'] = r), onCLS: (r) => (reporters['cls'] = r) };
  return { sentry, vitals, reporters };
}
const metric = (value: number) => ({ value }) as Metric;

describe('initObservability', () => {
  it('does nothing without a DSN: no init, no listeners', () => {
    const { sentry, vitals, reporters } = doubles();
    expect(initObservability(readWebEnv({}), 'https://app.example', sentry, vitals)).toBe(false);
    expect(sentry.init).not.toHaveBeenCalled();
    expect(reporters).toEqual({});
  });

  it('a malformed DSN switches Sentry off instead of breaking the page', () => {
    const { sentry, vitals } = doubles();
    expect(initObservability(readWebEnv({ VITE_SENTRY_DSN: 'not a url' }), 'https://app.example', sentry, vitals)).toBe(false);
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it('starts Sentry with browserTracingIntegration and trace propagation only to our own API', () => {
    const { sentry, vitals } = doubles();
    const env = readWebEnv({ VITE_SENTRY_DSN: 'https://public@o0.ingest.sentry.io/1', VITE_SENTRY_ENVIRONMENT: 'staging' });
    expect(initObservability(env, 'https://app.example', sentry, vitals)).toBe(true);
    const options = sentry.init.mock.calls[0]![0];
    expect(options).toMatchObject({ dsn: 'https://public@o0.ingest.sentry.io/1', environment: 'staging', sendDefaultPii: false });
    expect(options['integrations']).toEqual([{ name: 'BrowserTracing' }]);
    const targets = options['tracePropagationTargets'] as Array<string | RegExp>;
    expect(targets[0]).toBe('https://app.example');
    expect(targets.some((t) => t instanceof RegExp && t.test('/api/state'))).toBe(true);
    expect(targets.some((t) => t instanceof RegExp && t.test('https://third-party.example/api/'))).toBe(false);
  });

  it('sends LCP and INP in milliseconds and CLS without a unit, as Sentry measurements', () => {
    const { sentry, vitals, reporters } = doubles();
    initObservability(readWebEnv({ VITE_SENTRY_DSN: 'https://public@o0.ingest.sentry.io/1' }), 'https://app.example', sentry, vitals);
    reporters['lcp']!(metric(1800));
    reporters['inp']!(metric(120));
    reporters['cls']!(metric(0.05));
    expect(sentry.setMeasurement.mock.calls).toEqual([
      ['lcp', 1800, 'millisecond'],
      ['inp', 120, 'millisecond'],
      ['cls', 0.05, ''],
    ]);
  });
});

describe('readWebEnv', () => {
  it('defaults the environment name', () => {
    expect(readWebEnv({}).VITE_SENTRY_ENVIRONMENT).toBe('production');
  });
});
