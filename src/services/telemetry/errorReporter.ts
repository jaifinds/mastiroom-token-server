import { ENV_CONFIG } from '@/config';

/**
 * Lightweight telemetry & crash-reporting hook.
 * Safely logs in dev and provides a single integration point for Sentry /
 * Firebase Crashlytics via `EXPO_PUBLIC_SENTRY_DSN` without adding unlinked native deps.
 */
export function reportAppError(scope: string, error: unknown, context?: Record<string, unknown>): void {
  const detail = error instanceof Error ? error.message : String(error);
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.warn(`[MastiRoom:${scope}]`, detail, context ?? '');
  } else if (ENV_CONFIG.sentryDsn) {
    // Production hook: forward sanitized event to Sentry / Crashlytics SDK when linked.
    console.warn(`[MastiRoom:${scope}]`, detail);
  }
}

export function trackAppEvent(name: string, props?: Record<string, unknown>): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.warn(`[MastiRoom:Event] ${name}`, props ?? '');
  }
}
