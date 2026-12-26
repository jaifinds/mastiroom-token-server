import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { ECONOMY_CONFIG, REWARDED_AD_STREAK_CONFIG } from '@/constants';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { CoinWalletState, CosmeticItem } from '@/types';

interface EconomyDrawerModalProps {
  visible: boolean;
  initialTab?: 'coins' | 'shop';
  wallet: CoinWalletState;
  catalog: readonly CosmeticItem[];
  isDailyClaimed: boolean;
  isAdLoading: boolean;
  adStreakCount?: number;
  adWaitSecondsLeft?: number;
  isAdOnStreakCooldown?: boolean;
  nextAdRewardCoins?: number;
  feedback: { kind: 'success' | 'error'; message: string } | null;
  onClearFeedback: () => void;
  onClose: () => void;
  onClaimDaily: () => void;
  onWatchRewardedAd: () => void;
  onPurchaseItem: (itemId: string) => void;
  onEquipItem: (itemId: string) => void;
}

export function EconomyDrawerModal({
  visible,
  initialTab = 'coins',
  wallet,
  catalog,
  isDailyClaimed,
  isAdLoading,
  adStreakCount = 0,
  adWaitSecondsLeft = 0,
  isAdOnStreakCooldown = false,
  nextAdRewardCoins = ECONOMY_CONFIG.rewardedAdCoins,
  feedback,
  onClearFeedback,
  onClose,
  onClaimDaily,
  onWatchRewardedAd,
  onPurchaseItem,
  onEquipItem,
}: EconomyDrawerModalProps) {
  const [tab, setTab] = useState<'coins' | 'shop'>(initialTab);
  const insets = useSafeAreaInsets();

  React.useEffect(() => {
    if (visible) {
      setTab(initialTab);
      void services.ads.preloadRewardedAd?.();
    }
  }, [initialTab, visible]);

  const avatars = catalog.filter((i) => i.kind === 'avatar');
  const badges = catalog.filter((i) => i.kind === 'badge');

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            Shadows.hero,
            { paddingBottom: Math.max(Spacing.xxl, insets.bottom + Spacing.md) },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.balanceWrap}>
              <View style={styles.goldCircle}>
                <Ionicons name="sparkles" size={16} color="#5B3800" />
              </View>
              <View>
                <Text style={[Typography.micro, styles.balLabel]}>YOUR BALANCE</Text>
                <Text style={[Typography.screenTitle, styles.balValue]}>
                  {wallet.balance.toLocaleString()} Coins
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => {
                onClearFeedback();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Close coins and shop drawer"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          {/* Tabs */}
          <View style={styles.tabs}>
            <Pressable
              onPress={() => setTab('coins')}
              style={[styles.tabBtn, tab === 'coins' && styles.tabBtnActive]}
            >
              <Text style={[Typography.caption, tab === 'coins' ? styles.tabTextActive : styles.tabText]}>
                Earn Coins
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab('shop')}
              style={[styles.tabBtn, tab === 'shop' && styles.tabBtnActive]}
            >
              <Text style={[Typography.caption, tab === 'shop' ? styles.tabTextActive : styles.tabText]}>
                Avatars & Badges
              </Text>
            </Pressable>
          </View>

          {/* Status Feedback */}
          {feedback ? (
            <View
              style={[
                styles.feedbackBanner,
                feedback.kind === 'success' ? styles.fbSuccess : styles.fbError,
              ]}
            >
              <Ionicons
                name={feedback.kind === 'success' ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={feedback.kind === 'success' ? Colors.successDark : Colors.dangerDark}
              />
              <Text
                style={[
                  Typography.caption,
                  {
                    color: feedback.kind === 'success' ? Colors.successDark : Colors.dangerDark,
                    flex: 1,
                  },
                ]}
              >
                {feedback.message}
              </Text>
            </View>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {tab === 'coins' ? (
              <>
                {/* Daily Check-in */}
                <View style={styles.actionCard}>
                  <View style={styles.actionTop}>
                    <View style={[styles.iconTile, { backgroundColor: Colors.primarySoft }]}>
                      <Ionicons name="calendar" size={22} color={Colors.primaryDark} />
                    </View>
                    <View style={styles.actionCopy}>
                      <Text style={[Typography.cardTitle, styles.cardTitle]}>Daily Check-in</Text>
                      <Text style={[Typography.caption, styles.cardDesc]}>
                        Claim +{ECONOMY_CONFIG.dailyCheckInReward} coins once per day. Streak: {wallet.dailyStreak}
                      </Text>
                    </View>
                  </View>
                  <AppButton
                    label={isDailyClaimed ? 'Claimed Today' : `Claim +${ECONOMY_CONFIG.dailyCheckInReward}`}
                    variant={isDailyClaimed ? 'secondary' : 'success'}
                    disabled={isDailyClaimed}
                    fullWidth
                    compact
                    onPress={onClaimDaily}
                  />
                </View>

                {/* 3-Ad Rewarded Streak */}
                <View style={styles.actionCard}>
                  <View style={styles.actionTop}>
                    <View style={[styles.iconTile, { backgroundColor: Colors.goldSoft }]}>
                      <Ionicons name="videocam" size={22} color={Colors.goldDark} />
                    </View>
                    <View style={styles.actionCopy}>
                      <Text style={[Typography.cardTitle, styles.cardTitle]}>
                        Watch Ad Streak ({Math.min(adStreakCount, REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak)}/
                        {REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak})
                      </Text>
                      <Text style={[Typography.caption, styles.cardDesc]}>
                        {isAdOnStreakCooldown
                          ? `All 3 ads watched! Short policy cooldown: ${adWaitSecondsLeft}s.`
                          : `Watch up to 3 ads back-to-back (+${REWARDED_AD_STREAK_CONFIG.rewardsByStep.join(' / +')} Coins). Next: +${nextAdRewardCoins} Coins.`}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.streakRow}>
                    {REWARDED_AD_STREAK_CONFIG.rewardsByStep.map((coins, idx) => {
                      const done = idx < adStreakCount;
                      const current = !isAdOnStreakCooldown && idx === adStreakCount;
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.streakChip,
                            done && styles.streakChipDone,
                            current && styles.streakChipCurrent,
                          ]}
                        >
                          <Ionicons
                            name={done ? 'checkmark-circle' : 'play-circle-outline'}
                            size={14}
                            color={done ? Colors.successDark : current ? Colors.goldDark : Colors.textMuted}
                          />
                          <Text
                            style={[
                              Typography.micro,
                              {
                                color: done
                                  ? Colors.successDark
                                  : current
                                    ? Colors.goldDark
                                    : Colors.textSecondary,
                                fontVariant: ['tabular-nums'],
                              },
                            ]}
                          >
                            +{coins} Coins
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  <Text style={[Typography.micro, styles.disclosure]}>
                    Coins are credited automatically only after the full video finishes.
                  </Text>
                  <AppButton
                    label={
                      isAdLoading
                        ? 'Loading Video Ad...'
                        : isAdOnStreakCooldown
                          ? `Cooldown (${adWaitSecondsLeft}s)`
                          : adWaitSecondsLeft > 0
                            ? `Next Ad Ready (${adWaitSecondsLeft}s)`
                            : feedback?.kind === 'error'
                              ? `Try Again (${nextAdRewardCoins} Coins)`
                              : `Watch Ad ${adStreakCount + 1}/${REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak} (+${nextAdRewardCoins} Coins)`
                    }
                    variant={isAdOnStreakCooldown ? 'secondary' : 'gold'}
                    loading={isAdLoading}
                    disabled={isAdLoading || adWaitSecondsLeft > 0}
                    fullWidth
                    compact
                    onPress={onWatchRewardedAd}
                  />
                </View>

                {/* Ranked Entry Info */}
                <View style={styles.infoBox}>
                  <Ionicons name="trophy" size={18} color={Colors.goldDark} />
                  <Text style={[Typography.caption, styles.infoText]}>
                    Ranked Room entry costs {ECONOMY_CONFIG.rankedEntryFee} coins for a {ECONOMY_CONFIG.rankedPrizePool}-coin prize pool.
                  </Text>
                </View>
              </>
            ) : (
              <>
                <Text style={[Typography.caption, styles.groupHeading]}>Avatars</Text>
                <View style={styles.grid}>
                  {avatars.map((item) => {
                    const owned = wallet.ownedAvatarIds.includes(item.id);
                    const equipped = wallet.equippedAvatarId === item.id;
                    return (
                      <CosmeticTile
                        key={item.id}
                        item={item}
                        owned={owned}
                        equipped={equipped}
                        canAfford={wallet.balance >= item.price}
                        onPress={() => (owned ? onEquipItem(item.id) : onPurchaseItem(item.id))}
                      />
                    );
                  })}
                </View>

                <Text style={[Typography.caption, styles.groupHeading]}>Profile Badges</Text>
                <View style={styles.grid}>
                  {badges.map((item) => {
                    const owned = wallet.ownedBadgeIds.includes(item.id);
                    const equipped = wallet.equippedBadgeId === item.id;
                    return (
                      <CosmeticTile
                        key={item.id}
                        item={item}
                        owned={owned}
                        equipped={equipped}
                        canAfford={wallet.balance >= item.price}
                        onPress={() => (owned ? onEquipItem(item.id) : onPurchaseItem(item.id))}
                      />
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function CosmeticTile({
  item,
  owned,
  equipped,
  canAfford,
  onPress,
}: {
  item: CosmeticItem;
  owned: boolean;
  equipped: boolean;
  canAfford: boolean;
  onPress: () => void;
}) {
  return (
    <View style={[styles.cosmeticCard, equipped && styles.cosmeticEquipped]}>
      <View style={[styles.cosmeticIcon, { backgroundColor: item.accentColor }]}>
        <Text style={styles.cosmeticEmoji}>{item.symbol}</Text>
      </View>
      <Text style={[Typography.caption, styles.cosmeticName]} numberOfLines={1}>
        {item.name}
      </Text>
      <AppButton
        label={equipped ? 'Equipped' : owned ? 'Equip' : `${item.price} Coins`}
        variant={equipped ? 'success' : owned ? 'secondary' : canAfford ? 'primary' : 'secondary'}
        disabled={equipped || (!owned && !canAfford)}
        compact
        fullWidth
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    maxHeight: '84%',
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  balanceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  goldCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balLabel: {
    color: Colors.textMuted,
  },
  balValue: {
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  closeBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: TouchTarget.min - 4,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: Colors.surface,
  },
  tabText: {
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: Colors.primaryDark,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  fbSuccess: {
    backgroundColor: Colors.successSoft,
  },
  fbError: {
    backgroundColor: Colors.dangerSoft,
  },
  body: {
    gap: Spacing.md,
    paddingBottom: Spacing.md,
  },
  actionCard: {
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  actionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCopy: {
    flex: 1,
  },
  streakRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  disclosure: {
    color: Colors.textMuted,
    textAlign: 'center',
  },
  streakChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    borderRadius: Radii.pill,
    paddingVertical: 5,
  },
  streakChipDone: {
    backgroundColor: Colors.successSoft,
    borderColor: Colors.success,
  },
  streakChipCurrent: {
    backgroundColor: Colors.goldSoft,
    borderColor: Colors.gold,
  },
  cardTitle: {
    color: Colors.textPrimary,
  },
  cardDesc: {
    color: Colors.textSecondary,
    fontWeight: '500',
    marginTop: 2,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.goldSoft,
    borderRadius: Radii.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.goldLight,
  },
  infoText: {
    flex: 1,
    color: '#623C00',
    fontWeight: '600',
  },
  groupHeading: {
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  cosmeticCard: {
    width: '48%',
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: Colors.borderSubtle,
    padding: Spacing.sm + 2,
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  cosmeticEquipped: {
    borderColor: Colors.success,
    backgroundColor: Colors.successSoft,
  },
  cosmeticIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cosmeticEmoji: {
    fontSize: 26,
  },
  cosmeticName: {
    color: Colors.textPrimary,
  },
});
