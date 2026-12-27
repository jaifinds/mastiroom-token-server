import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

interface VirtualJoystickProps {
  size?: number;
  onChange: (vec: { x: number; y: number }) => void;
}

/**
 * Translucent pink/magenta circular virtual joystick matching `00:00`–`01:55`
 * (`#E86B9A` glowing outer rim with smooth clamped inner thumb).
 */
export function VirtualJoystick({ size = 86, onChange }: VirtualJoystickProps) {
  const maxR = size * 0.34;
  const thumbAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderMove: (_, g) => {
          const dist = Math.hypot(g.dx, g.dy);
          const scale = dist > maxR ? maxR / dist : 1;
          const nx = g.dx * scale;
          const ny = g.dy * scale;
          thumbAnim.setValue({ x: nx, y: ny });
          onChange({ x: nx / maxR, y: ny / maxR });
        },
        onPanResponderRelease: () => {
          Animated.spring(thumbAnim, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
            friction: 6,
          }).start();
          onChange({ x: 0, y: 0 });
        },
        onPanResponderTerminate: () => {
          thumbAnim.setValue({ x: 0, y: 0 });
          onChange({ x: 0, y: 0 });
        },
      }),
    [maxR, onChange, thumbAnim],
  );

  return (
    <View
      {...pan.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel="Movement joystick"
      style={[
        styles.outer,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Animated.View
        style={[
          styles.thumb,
          {
            width: size * 0.42,
            height: size * 0.42,
            borderRadius: size * 0.21,
            transform: [{ translateX: thumbAnim.x }, { translateY: thumbAnim.y }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderWidth: 2,
    borderColor: 'rgba(232,107,154,0.68)',
    backgroundColor: 'rgba(232,107,154,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    borderWidth: 4,
    borderColor: '#EC4899',
    backgroundColor: 'rgba(236,72,153,0.18)',
  },
});
