import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { computeCoinShortfall } from '@/domain/voiceRecovery';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';

interface InsufficientCoinsModalProps {
  visible: boolean;
  label: string;
  currentBalance: number;
  requiredCoins: number;
  nextAdRewardCoins: number;
  isAdLoading: boolean;
  adWaitSecondsLeft: number;
  feedback: { kind: 'success' | 'error'; message: string } | null;
  onWatchAd: () => void;
  onOpenFreeCoins: () => void;
  onClose: () => void;
}

/**
 * Friendly "Not Enough Coins" modal shown instead of dead-end errors when
 * creating/joining/re-entering a match without enough entry coins.
 */
export function InsufficientCoinsModal({
  visible,
  label,
  currentBalance,
  requiredCoins,
  nextAdRewardCoins,
  isAdLoading,
  adWaitSecondsLeft,
  feedback,
  onWatchAd,
  onOpenFreeCoins,
  onClose,
}: InsufficientCoinsModalProps) {
  const { shortfall, sufficient } = computeCoinShortfall(currentBalance, requiredCoins);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, Shadows.hero]}>
          <View style={styles.iconCircle}>
            <Ionicons
              name={sufficient ? 'checkmark-circle' : 'wallet-outline'}
              size={30}
              color={sufficient ? Colors.successDark : Colors.goldDark}
            />
          </View>

          <Text style={[Typography.screenTitle, styles.title]}>
            {sufficient ? 'Ready to Play!' : 'Not Enough Coins'}
          </Text>
          <Text style={[Typography.caption, styles.subtitle]}>
            {sufficient
              ? `You now have ${currentBalance} coins for ${label}.`
              : `${label} requires ${requiredCoins} coins. You need ${shortfall} more coin${shortfall === 1 ? '' : 's'}.`}
          </Text>

          <View style={styles.summaryBox}>
            <View style={styles.summaryCol}>
              <Text style={styles.summaryLabel}>YOUR BALANCE</Text>
              <Text style={styles.summaryVal}>{currentBalance.toLocaleString()} Coins</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.summaryCol}>
              <Text style={styles.summaryLabel}>ENTRY FEE</Text>
              <Text style={styles.summaryVal}>{requiredCoins.toLocaleString()} Coins</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.summaryCol}>
              <Text style={styles.summaryLabel}>SHORTFALL</Text>
              <Text style={[styles.summaryVal, { color: sufficient ? Colors.successDark : Colors.dangerDark }]}>
                {shortfall.toLocaleString()} Coins
              </Text>
            </View>
          </View>

          {feedback ? (
            <View
              style={[
                styles.feedback,
                feedback.kind === 'success' ? styles.fbOk : styles.fbErr,
              ]}
            >
              <Text
                style={[
                  Typography.caption,
                  { color: feedback.kind === 'success' ? Colors.successDark : Colors.dangerDark, textAlign: 'center' },
                ]}
              >
                {feedback.message}
              </Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            {!sufficient ? (
              <AppButton
                label={
                  isAdLoading
                    ? 'Loading Ad...'
                    : adWaitSecondsLeft > 0
                      ? `Next Ad Ready (${adWaitSecondsLeft}s)`
                      : `Watch Ad to Earn +${nextAdRewardCoins} Coins`
                }
                variant="gold"
                fullWidth
                loading={isAdLoading}
                disabled={isAdLoading || adWaitSecondsLeft > 0}
                icon={<Ionicons name="videocam" size={18} color="#3A2300" />}
                onPress={onWatchAd}
              />
            ) : null}

            <AppButton
              label={sufficient ? 'Continue' : 'Daily Tasks / Free Coins'}
              variant={sufficient ? 'success' : 'primary'}
              fullWidth
              compact
              onPress={sufficient ? onClose : onOpenFreeCoins}
            />

            {!sufficient ? (
              <Pressable onPress={onClose} accessibilityRole="button" style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.goldSoft,
    borderWidth: 2,
    borderColor: Colors.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  summaryBox: {
    width: '100%',
    flexDirection: 'row',
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingVertical: Spacing.sm + 2,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  divider: {
    width: 1,
    backgroundColor: Colors.borderSubtle,
  },
  summaryLabel: {
    color: Colors.textMuted,
    fontSize: 9.5,
    fontWeight: '800',
  },
  summaryVal: {
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  feedback: {
    width: '100%',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  fbOk: { backgroundColor: Colors.successSoft },
  fbErr: { backgroundColor: Colors.dangerSoft },
  actions: {
    width: '100%',
    gap: Spacing.xs + 2,
  },
  cancelBtn: {
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: Colors.textSecondary,
    fontSize: 13.5,
    fontWeight: '700',
  },
});
