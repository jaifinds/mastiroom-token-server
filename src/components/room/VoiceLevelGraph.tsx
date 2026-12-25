import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Radii } from '@/theme';

interface VoiceLevelGraphProps {
  active: boolean;
  /** Optional real-time normalized audio level (0..1) from LiveKit */
  level?: number;
  color?: string;
  barCount?: number;
}

/** Symmetrical center-tapered waveform matching UI reference 3 */
const TAPER_PROFILE = [
  0.18, 0.28, 0.42, 0.34, 0.62, 0.85, 0.56, 1.0, 0.58, 0.88, 0.54, 0.36, 0.44, 0.26, 0.18,
] as const;

export function VoiceLevelGraph({
  active,
  level = 0,
  color = '#7DD3FC',
  barCount = 15,
}: VoiceLevelGraphProps) {
  const anims = useRef<Animated.Value[]>(
    Array.from({ length: barCount }, () => new Animated.Value(0.18)),
  ).current;

  useEffect(() => {
    if (!active) {
      anims.forEach((v) => {
        v.stopAnimation();
        Animated.timing(v, { toValue: 0.15, duration: 140, useNativeDriver: true }).start();
      });
      return;
    }

    if (level > 0.05) {
      const clamped = Math.max(0.25, Math.min(1, level * 1.45));
      anims.forEach((v, idx) => {
        v.stopAnimation();
        const profile = TAPER_PROFILE[idx % TAPER_PROFILE.length];
        Animated.timing(v, {
          toValue: Math.max(0.18, Math.min(1, clamped * profile)),
          duration: 95,
          useNativeDriver: true,
        }).start();
      });
      return;
    }

    const loops = anims.map((v, idx) => {
      const peak = TAPER_PROFILE[idx % TAPER_PROFILE.length];
      const dur = 190 + (idx % 5) * 45;
      return Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: Math.max(0.24, peak), duration: dur, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.14 + (idx % 2) * 0.06, duration: dur + 45, useNativeDriver: true }),
        ]),
      );
    });
    loops.forEach((l) => l.start());
    return () => {
      loops.forEach((l) => l.stop());
    };
  }, [active, anims, level]);

  return (
    <View style={styles.row} accessibilityLabel="Voice level graph">
      {anims.map((scaleY, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.bar,
            {
              backgroundColor: idx >= 5 && idx <= 9 ? '#E0F2FE' : color,
              transform: [{ scaleY }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 30,
  },
  bar: {
    width: 3,
    height: 30,
    borderRadius: Radii.pill,
  },
});
