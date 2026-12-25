import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { computeLevelProgress } from '@/domain';
import { Colors, Radii, Spacing, Typography } from '@/theme';

interface XpProgressBarProps {
  xp: number;
  compact?: boolean;
}

export function XpProgressBar({ xp, compact = false }: XpProgressBarProps) {
  const progress = computeLevelProgress(xp);
  const pct = Math.max(4, Math.round(progress.progressRatio * 100));

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.labelRow}>
        <Text style={[compact ? Typography.micro : Typography.caption, styles.level]}>
          Lv.{progress.level}
        </Text>
        <Text style={[compact ? Typography.micro : Typography.caption, styles.xpText]}>
          {progress.xpIntoLevel}/{progress.xpForNextLevel} EXP
        </Text>
      </View>
      <View style={[styles.track, compact && styles.trackCompact]}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 4,
    width: '100%',
  },
  wrapCompact: {
    gap: 2,
    maxWidth: 132,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  level: {
    color: Colors.primaryDark,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  xpText: {
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    overflow: 'hidden',
  },
  trackCompact: {
    height: 5,
  },
  fill: {
    height: '100%',
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
  },
});
