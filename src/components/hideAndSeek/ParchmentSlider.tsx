import React, { useMemo, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

interface ParchmentSliderProps {
  value: number; // 0..100
  onChange: (next: number) => void;
  accessibilityLabel: string;
}

/**
 * Custom aged-parchment horizontal slider matching `f_24` / `f_25`:
 * cream filled bar, warm brown track, notched wooden rectangular knob.
 */
export function ParchmentSlider({
  value,
  onChange,
  accessibilityLabel,
}: ParchmentSliderProps) {
  const [trackW, setTrackW] = useState(180);
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  const setFromX = (x: number) => {
    const ratio = Math.max(0, Math.min(1, x / Math.max(1, trackW)));
    onChange(Math.round(ratio * 100));
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => setFromX(evt.nativeEvent.locationX),
        onPanResponderMove: (evt) => setFromX(evt.nativeEvent.locationX),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trackW, onChange],
  );

  const thumbLeft = (clamped / 100) * Math.max(0, trackW - 26);

  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
      accessibilityRole="adjustable"
      accessibilityLabel={`${accessibilityLabel}: ${clamped}`}
      style={styles.hitArea}
    >
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${clamped}%` }]} />
      </View>
      <View style={[styles.knob, { left: thumbLeft }]}>
        <View style={styles.notch} />
        <View style={styles.notch} />
        <View style={styles.notch} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    flex: 1,
    height: 30,
    justifyContent: 'center',
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#9C7B54',
    overflow: 'hidden',
  },
  fill: {
    height: 8,
    backgroundColor: '#F3E1BE',
    borderRadius: 4,
  },
  knob: {
    position: 'absolute',
    width: 26,
    height: 22,
    borderRadius: 4,
    backgroundColor: '#E8CFA2',
    borderWidth: 1,
    borderColor: '#A98457',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  notch: {
    width: 2,
    height: 11,
    borderRadius: 1,
    backgroundColor: '#B59063',
  },
});
