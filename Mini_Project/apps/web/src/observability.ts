// apps/web/src/observability.ts — Sentry with tracing, error reports from the React error boundary, and the Core Web Vitals
// sent as measurements. It is loaded with a dynamic import() only when a DSN is configured, so a build without one ships none
// of it and starts nothing: no network, no listeners.
import * as Sentry from '@sentry/react';
import { onCLS, onINP, onLCP, type Metric } from 'web-vitals';
import type { SentrySettings } from './env.ts';

export interface SentryLike {
  init(options: Record<string, unknown>): unknown;
  browserTracingIntegration(): unknown;
  setMeasurement(name: string, value: number, unit: string): void;
  captureException(error: unknown, hint?: Record<string, unknown>): unknown;
}
export interface Vitals {
  onLCP(report: (metric: Metric) => void): void;
  onINP(report: (metric: Metric) => void): void;
  onCLS(report: (metric: Metric) => void): void;
}

// CLS has no unit; LCP and INP are milliseconds
const UNITS = { lcp: 'millisecond', inp: 'millisecond', cls: '' } as const;

let active: SentryLike | null = null;

export function initObservability(settings: SentrySettings, origin: string, sentry: SentryLike = Sentry, vitals: Vitals = { onLCP, onINP, onCLS }): void {
  sentry.init({
    dsn: settings.dsn,
    environment: settings.environment,
    integrations: [sentry.browserTracingIntegration()],
    tracesSampleRate: 0.2,
    // trace headers go only to our own API, never to a third party
    tracePropagationTargets: [origin, /^\/api\//],
    sendDefaultPii: false,
  });
  active = sentry;
  const report = (name: keyof typeof UNITS) => (metric: Metric) => sentry.setMeasurement(name, metric.value, UNITS[name]);
  vitals.onLCP(report('lcp'));
  vitals.onINP(report('inp'));
  vitals.onCLS(report('cls'));
}

// Called by the error boundary. Without init() it does nothing.
export function captureError(error: unknown, componentStack: string | null | undefined): boolean {
  if (!active) return false;
  active.captureException(error, { contexts: { react: { componentStack: componentStack ?? '' } } });
  return true;
}
