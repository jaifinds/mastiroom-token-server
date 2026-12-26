interface ExpoHapticsLike {
  impactAsync?: (style: unknown) => Promise<void>;
  notificationAsync?: (type: unknown) => Promise<void>;
  ImpactFeedbackStyle?: { Light: unknown; Medium: unknown; Heavy: unknown };
  NotificationFeedbackType?: { Success: unknown; Warning: unknown; Error: unknown };
}

function getHaptics(): ExpoHapticsLike | null {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-haptics') as ExpoHapticsLike;
  } catch {
    return null;
  }
}

function vibrateFallback(pattern: number | number[]): void {
  if (process.env.NODE_ENV === 'test') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rn = require('react-native') as { Vibration?: { vibrate: (p: number | number[]) => void } };
    rn.Vibration?.vibrate(pattern);
  } catch {
    // Ignore outside React Native runtime
  }
}

export function triggerTrickstersHaptic(
  kind: 'tap' | 'card' | 'question' | 'safe_cut' | 'explosion',
  enabled: boolean,
): void {
  if (!enabled || process.env.NODE_ENV === 'test') return;
  const h = getHaptics();
  try {
    if (h?.impactAsync && h.ImpactFeedbackStyle && h.notificationAsync && h.NotificationFeedbackType) {
      if (kind === 'tap') {
        void h.impactAsync(h.ImpactFeedbackStyle.Light);
      } else if (kind === 'card') {
        void h.impactAsync(h.ImpactFeedbackStyle.Medium);
      } else if (kind === 'question') {
        void h.notificationAsync(h.NotificationFeedbackType.Warning);
      } else if (kind === 'safe_cut') {
        void h.notificationAsync(h.NotificationFeedbackType.Success);
      } else {
        void h.notificationAsync(h.NotificationFeedbackType.Error);
        vibrateFallback([0, 120, 50, 180]);
      }
      return;
    }
    vibrateFallback(kind === 'explosion' ? [0, 120, 50, 180] : kind === 'question' ? 45 : 22);
  } catch {
    // Non-fatal haptics fallback
  }
}
