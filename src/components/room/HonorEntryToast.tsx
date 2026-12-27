import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { getCosmeticById } from '@/constants';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';
import type { HonorAnnouncement } from '@/types';

interface HonorEntryToastProps {
  announcement: HonorAnnouncement | null;
  entryEffectId?: string;
}

/**
 * Animated room entry announcement supporting high-rank banners AND purchasable
 * Gold Entry Effects (`fx-sparkle`, `fx-electric`, `fx-royal`).
 */
export function HonorEntryToast({ announcement, entryEffectId }: HonorEntryToastProps) {
  const translateY = useRef(new Animated.Value(-70)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!announcement) {
      Animated.parallel([
        Animated.timing(translateY, { toValue: -70, duration: 200, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
      return;
    }

    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, damping: 14, stiffness: 140 }),
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [announcement, opacity, translateY]);

  if (!announcement) return null;

  const effect = entryEffectId ? getCosmeticById(entryEffectId) : null;
  const gradientColors: readonly [string, string] =
    effect?.id === 'fx-electric'
      ? ['#312E81', '#0284C7']
      : effect?.id === 'fx-sparkle'
        ? ['#0369A1', '#06B6D4']
        : effect?.id === 'fx-royal'
          ? ['#78350F', '#D97706']
          : ['#FEF3C7', '#FDE68A'];
  const isDarkBanner =
    effect?.id === 'fx-electric' || effect?.id === 'fx-sparkle' || effect?.id === 'fx-royal';

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrap,
        { opacity, transform: [{ translateY }] },
      ]}
    >
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[
          styles.toast,
          Shadows.floating,
          { borderColor: effect?.id === 'fx-royal' ? '#FDE047' : isDarkBanner ? '#7DD3FC' : '#F59E0B' },
        ]}
      >
        <View style={[styles.crown, isDarkBanner && { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
          <Ionicons
            name={
              effect?.id === 'fx-electric'
                ? 'flash'
                : effect?.id === 'fx-royal'
                  ? 'ribbon'
                  : 'sparkles'
            }
            size={14}
            color={isDarkBanner ? '#FEF08A' : '#5B3800'}
          />
        </View>
        <Text
          style={[Typography.caption, styles.text, isDarkBanner && { color: '#FFFFFF' }]}
          numberOfLines={1}
        >
          <Text style={[styles.rankText, isDarkBanner && { color: '#FDE047' }]}>
            {announcement.rank.toUpperCase()}{' '}
          </Text>
          {announcement.playerName} entered the room!
        </Text>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 8,
    left: Spacing.md,
    right: Spacing.md,
    zIndex: 50,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.goldSoft,
    borderWidth: 1.5,
    borderColor: Colors.gold,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    maxWidth: '100%',
  },
  crown: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#5B3800',
    flexShrink: 1,
  },
  rankText: {
    fontWeight: '900',
    color: '#8C5200',
  },
});
