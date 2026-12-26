/**
 * Pure runtime guard so Expo EAS OTA update checks safely skip in __DEV__,
 * Jest tests, and builds where expo-updates is disabled (e.g. Expo Go).
 */
export function shouldRunOtaCheck(isDev: boolean, isUpdatesEnabled: boolean): boolean {
  return !isDev && isUpdatesEnabled && process.env.NODE_ENV !== 'test';
}
