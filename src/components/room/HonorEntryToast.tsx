import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';
import type { HonorAnnouncement } from '@/types';

interface HonorEntryToastProps {
  announcement: HonorAnnouncement | null;
}

/**
 * Brief animated top toast displayed when a high-rank player (Platinum+) joins.
 */
export function HonorEntryToast({ announcement }: HonorEntryToastProps) {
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

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrap,
        { opacity, transform: [{ translateY }] },
      ]}
    >
      <View style={[styles.toast, Shadows.floating]}>
        <View style={styles.crown}>
          <Ionicons name="sparkles" size={14} color="#5B3800" />
        </View>
        <Text style={[Typography.caption, styles.text]} numberOfLines={1}>
          <Text style={styles.rankText}>{announcement.rank.toUpperCase()} </Text>
          {announcement.playerName} entered the room!
        </Text>
      </View>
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
