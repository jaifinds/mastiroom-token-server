import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { CATEGORY_BY_ID, GAME_TIMERS } from '@/constants';
import { formatWordRevealText } from '@/domain/wordReveal';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';
import type { CategoryId, PrivatePlayerState } from '@/types';

interface WordRevealOverlayProps {
  visible: boolean;
  activeCategory: CategoryId | null;
  privateState: PrivatePlayerState | null;
  secondsLeft: number;
  onContinue: () => void;
}

/**
 * Centered Quick-Glance Word Popup Overlay.
 * Displays a brief 3-second centered popup reading "Your word is <word>"
 * (shrinking bar + tap-to-dismiss "Got it").
 *
 * BLIND-SPY PRIVACY:
 * - In "Who's the Spy", BOTH Civilians and the Spy see "Your word is <word>"
 *   with their own assigned word (decoy word for Spy, zero role disclosure).
 * - In "Wordless Spy", Civilians see "Your word is <word>" while the Spy
 *   receives `assignedWord: null` and sees "BLANK" (never seeing a civilian word).
 */
export function WordRevealOverlay({
  visible,
  activeCategory,
  privateState,
  secondsLeft,
  onContinue,
}: WordRevealOverlayProps) {
  const category = activeCategory ? CATEGORY_BY_ID[activeCategory] : null;
  const display = formatWordRevealText(privateState);
  const progress = Math.max(
    0,
    Math.min(1, secondsLeft / GAME_TIMERS.wordRevealSeconds),
  );

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.cardWrap, Shadows.hero]}>
          <LinearGradient
            colors={['#2563EB', '#1646A8', '#0C2D75']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.card}
          >
            <View style={styles.topRow}>
              <View style={styles.catBadge}>
                <Text style={[Typography.caption, styles.catText]}>
                  {category ? `${category.emoji} ${category.label}` : 'Category Locked'}
                </Text>
              </View>
              <View style={styles.timerChip}>
                <Ionicons name="eye-outline" size={14} color="#FEF08A" />
                <Text style={styles.timerText}>{Math.max(0, secondsLeft)}s</Text>
              </View>
            </View>

            {/* Quick-glance countdown track */}
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.round(progress * 100)}%` },
                ]}
              />
            </View>

            <View style={styles.wordPanel}>
              {!display.isBlank && privateState ? (
                <Text style={styles.prefixText}>Your word is</Text>
              ) : (
                <Text style={styles.prefixText}>{display.headline}</Text>
              )}
              <Text
                style={[Typography.secretWord, styles.wordText]}
                accessibilityLabel={display.headline}
                numberOfLines={2}
              >
                {display.wordDisplay}
              </Text>
              <Text style={[Typography.caption, styles.inlineSummary]} numberOfLines={1}>
                {display.isBlank ? display.helperText : display.headline}
              </Text>
            </View>

            <View style={styles.privacyNotice}>
              <Ionicons name="lock-closed" size={14} color={Colors.goldLight} />
              <Text style={[Typography.caption, styles.privacyText]}>
                {display.helperText}
              </Text>
            </View>

            <AppButton
              label={`Got it (${Math.max(0, secondsLeft)}s)`}
              variant="gold"
              fullWidth
              compact
              onPress={onContinue}
            />
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,20,56,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 340,
    borderRadius: Radii.xl,
    borderWidth: 2,
    borderColor: '#93C5FD',
    overflow: 'hidden',
  },
  card: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm + 4,
  },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  catBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
  },
  catText: {
    color: Colors.textInverse,
  },
  timerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.36)',
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(254,240,138,0.55)',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  timerText: {
    color: '#FEF08A',
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '100%',
    height: 5,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radii.pill,
    backgroundColor: '#FDE047',
  },
  wordPanel: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 2,
    borderColor: '#FDE68A',
    paddingVertical: Spacing.lg + 2,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  prefixText: {
    color: Colors.textSecondary,
    fontSize: 13.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  wordText: {
    color: Colors.primaryDark,
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
  },
  inlineSummary: {
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 2,
  },
  privacyNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xs,
  },
  privacyText: {
    color: '#E0F2FE',
    textAlign: 'center',
    flexShrink: 1,
    fontWeight: '600',
  },
});
