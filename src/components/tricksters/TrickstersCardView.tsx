import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { TrickstersCardKind } from '@/types/tricksters';

interface TrickstersCardViewProps {
  kind?: TrickstersCardKind;
  faceDown?: boolean;
  selected?: boolean;
  revealStatus?: 'match' | 'bluff' | null;
  size?: 'sm' | 'md' | 'lg';
  onPress?: () => void;
}

const CARD_META: Record<
  TrickstersCardKind,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    colors: readonly [string, string];
    accent: string;
    ink: string;
  }
> = {
  sun: {
    label: 'SUN',
    icon: 'sunny',
    colors: ['#FEF3C7', '#F59E0B'],
    accent: '#92400E',
    ink: '#78350F',
  },
  moon: {
    label: 'MOON',
    icon: 'moon',
    colors: ['#DBEAFE', '#2563EB'],
    accent: '#1E3A8A',
    ink: '#1E3A8A',
  },
  star: {
    label: 'STAR',
    icon: 'star',
    colors: ['#D1FAE5', '#059669'],
    accent: '#065F46',
    ink: '#064E3B',
  },
  magician: {
    label: 'WILD',
    icon: 'sparkles',
    colors: ['#FCE7F3', '#9333EA'],
    accent: '#6B21A8',
    ink: '#581C87',
  },
};

export function TrickstersCardView({
  kind = 'sun',
  faceDown = false,
  selected = false,
  revealStatus = null,
  size = 'md',
  onPress,
}: TrickstersCardViewProps) {
  const dims =
    size === 'sm'
      ? { w: 40, h: 56, icon: 18, font: 7.5 }
      : size === 'lg'
        ? { w: 72, h: 102, icon: 30, font: 11 }
        : { w: 58, h: 84, icon: 24, font: 9.5 };

  const borderColor =
    revealStatus === 'match'
      ? '#22C55E'
      : revealStatus === 'bluff'
        ? '#EF4444'
        : selected
          ? '#FDE047'
          : faceDown
            ? 'rgba(245,158,11,0.45)'
            : '#FFF8EB';

  const body = faceDown ? (
    <LinearGradient
      colors={['#3A261A', '#1E140E']}
      style={[
        styles.card,
        {
          width: dims.w,
          height: dims.h,
          borderColor,
          borderWidth: selected || revealStatus ? 2.5 : 1.5,
        },
      ]}
    >
      <View style={styles.backPattern}>
        <Ionicons name="diamond" size={dims.icon * 0.72} color="rgba(245,158,11,0.72)" />
      </View>
    </LinearGradient>
  ) : (
    (() => {
      const meta = CARD_META[kind];
      return (
        <LinearGradient
          colors={meta.colors}
          style={[
            styles.card,
            {
              width: dims.w,
              height: dims.h,
              borderColor,
              borderWidth: selected || revealStatus ? 3 : 2,
              transform: [{ translateY: selected ? -12 : 0 }],
            },
          ]}
        >
          <Ionicons
            name={meta.icon}
            size={dims.icon * 0.42}
            color={meta.accent}
            style={styles.cornerTop}
          />
          <View style={styles.centerBadge}>
            <Ionicons name={meta.icon} size={dims.icon} color={meta.accent} />
          </View>
          <Text style={[styles.label, { color: meta.ink, fontSize: dims.font }]} numberOfLines={1}>
            {meta.label}
          </Text>
        </LinearGradient>
      );
    })()
  );

  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    paddingHorizontal: 3,
    overflow: 'hidden',
  },
  backPattern: {
    flex: 1,
    width: '100%',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  cornerTop: {
    alignSelf: 'flex-start',
    marginLeft: 2,
  },
  centerBadge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '900',
    letterSpacing: 0.4,
  },
});
