// Homework/Hw_3/web/src/observability.ts — Sentry with tracing, and the Core Web Vitals sent as measurements.
// Without a DSN nothing starts: no network, no listeners.
import * as Sentry from '@sentry/react';
import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';
import type { WebEnv } from './env.ts';

export interface SentryLike {
  init(options: Record<string, unknown>): unknown;
  browserTracingIntegration(): unknown;
  setMeasurement(name: string, value: number, unit: string): void;
}
export interface Vitals {
  onLCP(report: (metric: Metric) => void): void;
  onINP(report: (metric: Metric) => void): void;
  onCLS(report: (metric: Metric) => void): void;
}

// CLS has no unit; LCP and INP are milliseconds
const UNITS = { lcp: 'millisecond', inp: 'millisecond', cls: '' } as const;

export function initObservability(env: WebEnv, origin: string, sentry: SentryLike = Sentry, vitals: Vitals = { onLCP, onINP, onCLS }): boolean {
  if (!env.VITE_SENTRY_DSN) return false;
  sentry.init({
    dsn: env.VITE_SENTRY_DSN,
    environment: env.VITE_SENTRY_ENVIRONMENT,
    integrations: [sentry.browserTracingIntegration()],
    tracesSampleRate: 0.2,
    // trace headers go only to our own API, never to a third party
    tracePropagationTargets: [origin, /^\/api\//],
    sendDefaultPii: false,
  });
  const report = (name: keyof typeof UNITS) => (metric: Metric) => sentry.setMeasurement(name, metric.value, UNITS[name]);
  vitals.onLCP(report('lcp'));
  vitals.onINP(report('inp'));
  vitals.onCLS(report('cls'));
  return true;
}
