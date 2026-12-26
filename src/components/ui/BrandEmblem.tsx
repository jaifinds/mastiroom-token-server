import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface BrandEmblemProps {
  size?: number;
}

/**
 * Clean, flat, copyright-safe geometric Jokoo play-token crest.
 * Bold rounded "J" inside a royal-blue (#1141A5), bright yellow (#FDE047),
 * and cyan (#38BDF8) token — crisp from 32px badges up to 120px hero headers.
 */
export function BrandEmblem({ size = 96 }: BrandEmblemProps) {
  const outerRadius = Math.round(size * 0.28);
  const borderWidth = Math.max(2.5, Math.round(size * 0.045));
  const innerSize = Math.round(size * 0.78);
  const fontSize = Math.round(size * 0.56);
  const dotSize = Math.max(7, Math.round(size * 0.13));

  return (
    <View
      accessibilityLabel="Jokoo logo"
      style={[
        styles.outer,
        {
          width: size,
          height: size,
          borderRadius: outerRadius,
          borderWidth,
        },
      ]}
    >
      <View
        style={[
          styles.innerToken,
          {
            width: innerSize,
            height: innerSize,
            borderRadius: Math.round(innerSize * 0.28),
            borderWidth: Math.max(2, Math.round(size * 0.032)),
          },
        ]}
      >
        <Text
          allowFontScaling={false}
          style={[
            styles.letterJ,
            {
              fontSize,
              lineHeight: Math.round(fontSize * 1.05),
              marginTop: -Math.round(size * 0.02),
            },
          ]}
        >
          J
        </Text>
      </View>

      {/* Playful cyan spark accent dot */}
      <View
        style={[
          styles.cyanAccent,
          {
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            top: Math.round(size * 0.1),
            right: Math.round(size * 0.1),
          },
        ]}
      />
      <View
        style={[
          styles.cyanBar,
          {
            width: Math.round(size * 0.22),
            height: Math.max(3, Math.round(size * 0.05)),
            borderRadius: Math.round(size * 0.03),
            bottom: Math.round(size * 0.09),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: '#1141A5',
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  innerToken: {
    backgroundColor: '#1D4ED8',
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterJ: {
    color: '#FDE047',
    fontWeight: '900',
    includeFontPadding: false,
    textAlign: 'center',
    textShadowColor: 'rgba(11, 35, 98, 0.7)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  cyanAccent: {
    position: 'absolute',
    backgroundColor: '#38BDF8',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  cyanBar: {
    position: 'absolute',
    backgroundColor: '#38BDF8',
  },
});
