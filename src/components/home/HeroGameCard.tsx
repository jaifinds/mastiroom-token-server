import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';

interface HeroGameCardProps {
  onQuickPlay: () => void;
  isLoading: boolean;
}

export function HeroGameCard({ onQuickPlay, isLoading }: HeroGameCardProps) {
  return (
    <View style={[styles.shadowWrap, Shadows.hero]}>
      <LinearGradient
        colors={[Colors.roomGradientTop, Colors.roomGradientMid, Colors.roomGradientBottom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <View style={styles.decoOrbLarge} pointerEvents="none" />
        <View style={styles.decoOrbSmall} pointerEvents="none" />

        <View style={styles.badgeRow}>
          <View style={styles.livePill}>
            <View style={styles.liveDot} />
            <Text style={[Typography.micro, styles.liveText]}>6-PLAYER LIVE VOICE</Text>
          </View>
          <View style={styles.freePill}>
            <Text style={[Typography.micro, styles.freeText]}>FREE ENTRY</Text>
          </View>
        </View>

        <Text style={[Typography.heroTitle, styles.title]}>Who’s the Spy?</Text>
        <Text style={[Typography.body, styles.subtitle]}>
          5 civilians share one secret word. 1 blind Spy gets a close decoy. Talk, spot the bluff,
          and vote them out!
        </Text>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="mic" size={14} color={Colors.textInverse} />
            <Text style={[Typography.caption, styles.metaText]}>Voice Room</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="timer-outline" size={14} color={Colors.textInverse} />
            <Text style={[Typography.caption, styles.metaText]}>7s Category Vote</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="shield-outline" size={14} color={Colors.textInverse} />
            <Text style={[Typography.caption, styles.metaText]}>Private Word</Text>
          </View>
        </View>

        <AppButton
          label="Quick Play"
          variant="gold"
          fullWidth
          loading={isLoading}
          onPress={onQuickPlay}
          icon={<Ionicons name="play" size={18} color="#3A2300" />}
          style={styles.cta}
        />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowWrap: {
    borderRadius: Radii.xl,
  },
  card: {
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  decoOrbLarge: {
    position: 'absolute',
    right: -36,
    top: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  decoOrbSmall: {
    position: 'absolute',
    left: -24,
    bottom: -28,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#5CFFB4',
  },
  liveText: {
    color: Colors.textInverse,
  },
  freePill: {
    backgroundColor: 'rgba(23,185,120,0.9)',
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  freeText: {
    color: Colors.textInverse,
  },
  title: {
    color: Colors.textInverse,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    color: Colors.textInverseMuted,
    marginBottom: Spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    color: Colors.textInverse,
  },
  cta: {
    borderRadius: Radii.pill,
  },
});
