import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface BrandEmblemProps {
  size?: number;
}

/**
 * Clean, flat, copyright-safe geometric MastiRoom emblem.
 * Uses only bold brand shapes (#1141A5 blue, #38BDF8 cyan accent, #FDE047 yellow crest)
 * — zero animals, zero third-party or copyrighted characters.
 */
export function BrandEmblem({ size = 96 }: BrandEmblemProps) {
  const radius = Math.round(size * 0.28);
  const ringSize = Math.round(size * 0.78);
  const diamondSize = Math.round(size * 0.5);
  const iconSize = Math.round(size * 0.34);

  return (
    <View
      accessibilityLabel="MastiRoom emblem"
      style={[
        styles.outer,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth: Math.max(3, Math.round(size * 0.04)),
        },
      ]}
    >
      <View
        style={[
          styles.cyanRing,
          {
            width: ringSize,
            height: ringSize,
            borderRadius: ringSize / 2,
            borderWidth: Math.max(2, Math.round(size * 0.035)),
          },
        ]}
      >
        <View
          style={[
            styles.diamond,
            {
              width: diamondSize,
              height: diamondSize,
              borderRadius: Math.round(diamondSize * 0.22),
            },
          ]}
        >
          <Ionicons
            name="mic"
            size={iconSize}
            color="#1141A5"
            style={{ transform: [{ rotate: '-45deg' }] }}
          />
        </View>
      </View>
      <View
        style={[
          styles.sparkDot,
          {
            width: Math.max(8, Math.round(size * 0.12)),
            height: Math.max(8, Math.round(size * 0.12)),
            borderRadius: Math.round(size * 0.06),
            top: Math.round(size * 0.11),
            right: Math.round(size * 0.11),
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
  },
  cyanRing: {
    backgroundColor: '#1D4ED8',
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  diamond: {
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '45deg' }],
  },
  sparkDot: {
    position: 'absolute',
    backgroundColor: '#38BDF8',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
});
