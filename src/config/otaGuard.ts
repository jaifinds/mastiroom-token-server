/**
 * Pure runtime guards & display helpers for Expo EAS OTA updates
 * (zero React Native imports so Jest tests run fast).
 */
export function shouldRunOtaCheck(isDev: boolean, isUpdatesEnabled: boolean): boolean {
  return !isDev && isUpdatesEnabled && process.env.NODE_ENV !== 'test';
}

export type OtaBannerMode = 'hidden' | 'downloading' | 'ready';

export function getOtaBannerMode(params: {
  downloading: boolean;
  updateReady: boolean;
  dismissed: boolean;
}): OtaBannerMode {
  if (params.downloading) return 'downloading';
  if (params.updateReady && !params.dismissed) return 'ready';
  return 'hidden';
}

/**
 * Formats a real 0..1 fraction from `expo-updates` into a clean percentage label.
 * Returns null when progress is unavailable (never invents fake MB numbers).
 */
export function formatOtaProgressPercent(progress?: number | null): string | null {
  if (typeof progress !== 'number' || !Number.isFinite(progress) || progress <= 0) {
    return null;
  }
  const clamped = Math.min(100, Math.max(1, Math.round(progress * 100)));
  return `${clamped}%`;
}
