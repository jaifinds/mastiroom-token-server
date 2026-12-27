import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, AvatarBadge } from '@/components/ui';
import { ECONOMY_CONFIG, REWARDED_AD_STREAK_CONFIG } from '@/constants';
import {
  CHAT_BUBBLE_STYLES,
  EMOJI_PACK_ITEMS,
  NAME_STYLE_COLORS,
  PROFILE_BANNER_GRADIENTS,
  TITLE_LABELS,
  TRAIL_COLOR_HEX,
} from '@/domain/cosmeticStyles';
import {
  isCosmeticEquipped,
  isCosmeticOwned,
} from '@/services/economy/cosmeticWalletHelper';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { CoinWalletState, CosmeticItem, CosmeticKind } from '@/types';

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

const SHOP_CATEGORIES: ReadonlyArray<{ id: CosmeticKind; label: string }> = [
  { id: 'frame', label: 'Frames' },
  { id: 'animated_avatar', label: 'Animated' },
  { id: 'avatar', label: 'Avatars' },
  { id: 'name_style', label: 'Names' },
  { id: 'profile_banner', label: 'Banners' },
  { id: 'title', label: 'Titles' },
  { id: 'chat_bubble', label: 'Bubbles' },
  { id: 'emoji_pack', label: 'Emojis' },
  { id: 'footstep_trail', label: 'Trails' },
  { id: 'entry_effect', label: 'Entry FX' },
  { id: 'badge', label: 'Badges' },
];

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
  const [shopCat, setShopCat] = useState<CosmeticKind>('frame');
  const [boosterNotice, setBoosterNotice] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  React.useEffect(() => {
    if (visible) {
      setTab(initialTab);
      void services.ads.preloadRewardedAd?.();
    }
  }, [initialTab, visible]);

  const totalStreakCoins = REWARDED_AD_STREAK_CONFIG.rewardsByStep.reduce((s, v) => s + v, 0);
  const adStatusBadge = isAdLoading
    ? { label: 'LOADING AD', bg: '#DBEAFE', fg: '#1D4ED8' }
    : isAdOnStreakCooldown
      ? { label: `COOLDOWN ${adWaitSecondsLeft}s`, bg: '#F1F5F9', fg: '#475569' }
      : feedback?.kind === 'success' && feedback.message.toLowerCase().includes('ad')
        ? { label: 'REWARDED!', bg: '#DCFCE7', fg: '#15803D' }
        : feedback?.kind === 'error'
          ? { label: 'RETRY READY', bg: '#FEE2E2', fg: '#B91C1C' }
          : { label: 'READY', bg: '#FEF3C7', fg: '#B45309' };

  const visibleItems = catalog.filter((i) => i.kind === shopCat);
  const isOwned = (item: CosmeticItem): boolean => isCosmeticOwned(wallet, item);
  const isEquipped = (item: CosmeticItem): boolean => isCosmeticEquipped(wallet, item);

  const handleBuyBooster = async () => {
    if (!services.economy.purchaseDoubleXpBooster) return;
    const res = await services.economy.purchaseDoubleXpBooster(`xp2x:${Date.now()}`);
    setBoosterNotice(
      res.ok
        ? `2x XP Booster activated! (${res.data?.doubleXpMatchesLeft ?? 0} matches ready)`
        : (res.errorMessage ?? 'Not enough Gold.'),
    );
    setTimeout(() => setBoosterNotice(null), 2600);
  };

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
          {/* Royal Gold Balance Header */}
          <LinearGradient colors={['#FFFBEB', '#FEF3C7']} style={styles.heroHeader}>
            <View style={styles.balanceWrap}>
              <LinearGradient colors={['#FDE047', '#D97706']} style={styles.goldCircle}>
                <Ionicons name="star" size={18} color="#451A03" />
              </LinearGradient>
              <View>
                <Text style={styles.balLabel}>JOKOO GOLD VAULT</Text>
                <Text style={styles.balValue}>
                  {wallet.balance.toLocaleString()} Gold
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
              <Ionicons name="close" size={22} color="#78350F" />
            </Pressable>
          </LinearGradient>

          {/* Primary Tabs */}
          <View style={styles.tabs}>
            <Pressable
              onPress={() => setTab('coins')}
              style={[styles.tabBtn, tab === 'coins' && styles.tabBtnActive]}
            >
              <Ionicons
                name="play-circle"
                size={16}
                color={tab === 'coins' ? '#B45309' : Colors.textSecondary}
              />
              <Text style={[Typography.caption, tab === 'coins' ? styles.tabTextActive : styles.tabText]}>
                Reward Center
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab('shop')}
              style={[styles.tabBtn, tab === 'shop' && styles.tabBtnActive]}
            >
              <Ionicons
                name="sparkles"
                size={16}
                color={tab === 'shop' ? '#B45309' : Colors.textSecondary}
              />
              <Text style={[Typography.caption, tab === 'shop' ? styles.tabTextActive : styles.tabText]}>
                Gold Shop
              </Text>
            </Pressable>
          </View>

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
                {/* Redesigned Hero Rewarded Ad Card */}
                <LinearGradient
                  colors={['#0F172A', '#1E3A8A']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.adHeroCard}
                >
                  <View style={styles.adHeroTop}>
                    <View style={styles.adHeroTitleWrap}>
                      <View style={styles.adIconHalo}>
                        <Ionicons name="videocam" size={22} color="#FDE047" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.adHeroTitle}>Watch & Earn Gold</Text>
                        <Text style={styles.adHeroSub}>
                          Up to +{totalStreakCoins} Gold per 3-ad streak
                        </Text>
                      </View>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: adStatusBadge.bg }]}>
                      <Text style={[styles.statusPillTxt, { color: adStatusBadge.fg }]}>
                        {adStatusBadge.label}
                      </Text>
                    </View>
                  </View>

                  {/* 3-Step Visual Reward Ladder */}
                  <View style={styles.streakCardsRow}>
                    {REWARDED_AD_STREAK_CONFIG.rewardsByStep.map((coins, idx) => {
                      const done = idx < adStreakCount;
                      const current = !isAdOnStreakCooldown && idx === adStreakCount;
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.stepCard,
                            done && styles.stepCardDone,
                            current && styles.stepCardActive,
                          ]}
                        >
                          <Text style={styles.stepTag}>AD {idx + 1}</Text>
                          <Ionicons
                            name={done ? 'checkmark-circle' : current ? 'play-circle' : 'lock-open-outline'}
                            size={22}
                            color={done ? '#4ADE80' : current ? '#FDE047' : '#94A3B8'}
                          />
                          <Text style={[styles.stepCoins, done && { color: '#DCFCE7' }]}>
                            +{coins}
                          </Text>
                        </View>
                      );
                    })}
                  </View>

                  <Text style={styles.adDisclosure}>
                    {isAdOnStreakCooldown
                      ? `Streak complete! Next bonus batch unlocks in ${adWaitSecondsLeft}s.`
                      : 'Closing early earns 0 Gold. Coins credit strictly after video completion.'}
                  </Text>

                  <AppButton
                    label={
                      isAdLoading
                        ? 'Loading Video Ad...'
                        : isAdOnStreakCooldown
                          ? `Cooldown (${adWaitSecondsLeft}s)`
                          : adWaitSecondsLeft > 0
                            ? `Next Ad in ${adWaitSecondsLeft}s`
                            : feedback?.kind === 'error'
                              ? `Try Again (+${nextAdRewardCoins} Gold)`
                              : `Watch Ad ${adStreakCount + 1}/${REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak} (+${nextAdRewardCoins} Gold)`
                    }
                    variant={isAdOnStreakCooldown ? 'secondary' : 'gold'}
                    loading={isAdLoading}
                    disabled={isAdLoading || adWaitSecondsLeft > 0}
                    fullWidth
                    onPress={onWatchRewardedAd}
                  />
                </LinearGradient>

                {/* Daily Check-in Card */}
                <View style={styles.actionCard}>
                  <View style={styles.actionTop}>
                    <View style={[styles.iconTile, { backgroundColor: '#E0F2FE' }]}>
                      <Ionicons name="calendar" size={22} color="#0284C7" />
                    </View>
                    <View style={styles.actionCopy}>
                      <Text style={[Typography.cardTitle, styles.cardTitle]}>Daily Check-in</Text>
                      <Text style={[Typography.caption, styles.cardDesc]}>
                        Claim +{ECONOMY_CONFIG.dailyCheckInReward} Gold daily • Streak Day {wallet.dailyStreak}
                      </Text>
                    </View>
                  </View>
                  <AppButton
                    label={isDailyClaimed ? 'Claimed Today' : `Claim +${ECONOMY_CONFIG.dailyCheckInReward} Gold`}
                    variant={isDailyClaimed ? 'secondary' : 'success'}
                    disabled={isDailyClaimed}
                    fullWidth
                    compact
                    onPress={onClaimDaily}
                  />
                </View>

                {/* 2x XP Match Booster Card (Real Gold Sink!) */}
                <View style={styles.actionCard}>
                  <View style={styles.actionTop}>
                    <View style={[styles.iconTile, { backgroundColor: '#EDE9FE' }]}>
                      <Ionicons name="flash" size={22} color="#7C3AED" />
                    </View>
                    <View style={styles.actionCopy}>
                      <Text style={[Typography.cardTitle, styles.cardTitle]}>
                        2x XP Booster ({wallet.doubleXpMatchesLeft ?? 0} active)
                      </Text>
                      <Text style={[Typography.caption, styles.cardDesc]}>
                        Double match EXP for {ECONOMY_CONFIG.doubleXpBoosterMatches} games • {ECONOMY_CONFIG.doubleXpBoosterCost} Gold
                      </Text>
                    </View>
                  </View>
                  {boosterNotice ? (
                    <Text style={[Typography.caption, { color: '#6D28D9', fontWeight: '800' }]}>
                      {boosterNotice}
                    </Text>
                  ) : null}
                  <AppButton
                    label={`Buy 3 Matches (${ECONOMY_CONFIG.doubleXpBoosterCost} Gold)`}
                    variant={wallet.balance >= ECONOMY_CONFIG.doubleXpBoosterCost ? 'primary' : 'secondary'}
                    disabled={wallet.balance < ECONOMY_CONFIG.doubleXpBoosterCost}
                    fullWidth
                    compact
                    onPress={() => {
                      void handleBuyBooster();
                    }}
                  />
                </View>

                {/* Gold Sinks Overview */}
                <View style={styles.infoBox}>
                  <Ionicons name="gift" size={18} color="#B45309" />
                  <Text style={[Typography.caption, styles.infoText]}>
                    Spend Gold on 1-Gold Eggs & Roses in-game, Animated Frames, Entry FX, Custom Gallery DP ({ECONOMY_CONFIG.customGalleryDpFee} Gold), and Ranked tables!
                  </Text>
                </View>
              </>
            ) : (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.catChipRow}
                >
                  {SHOP_CATEGORIES.map((cat) => (
                    <Pressable
                      key={cat.id}
                      onPress={() => setShopCat(cat.id)}
                      style={[styles.catChip, shopCat === cat.id && styles.catChipActive]}
                    >
                      <Text
                        style={[
                          styles.catChipTxt,
                          shopCat === cat.id && styles.catChipTxtActive,
                        ]}
                      >
                        {cat.label}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <View style={styles.grid}>
                  {visibleItems.map((item) => {
                    const owned = isOwned(item);
                    const equipped = isEquipped(item);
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
      {item.kind === 'frame' || item.kind === 'animated_avatar' ? (
        <AvatarBadge
          avatarId={item.kind === 'animated_avatar' ? item.id : 'av-sky'}
          frameId={item.kind === 'frame' ? item.id : undefined}
          size={50}
          showBadge={false}
        />
      ) : item.kind === 'name_style' ? (
        <View style={styles.previewSlate}>
          <Text
            style={{
              color: NAME_STYLE_COLORS[item.id]?.color ?? item.accentColor,
              fontSize: 15,
              fontWeight: '900',
              letterSpacing: 0.3,
            }}
          >
            Jokoo
          </Text>
        </View>
      ) : item.kind === 'profile_banner' ? (
        <LinearGradient
          colors={PROFILE_BANNER_GRADIENTS[item.id] ?? [item.accentColor, '#1E293B']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.previewBanner}
        >
          <View style={styles.previewBannerDot} />
          <View style={styles.previewBannerBar} />
        </LinearGradient>
      ) : item.kind === 'title' ? (
        <View style={styles.previewCenterBox}>
          {TITLE_LABELS[item.id] ? (
            <View
              style={[
                styles.previewTitlePill,
                { backgroundColor: TITLE_LABELS[item.id]!.bg },
              ]}
            >
              <Text
                style={{
                  color: TITLE_LABELS[item.id]!.fg,
                  fontSize: 11,
                  fontWeight: '900',
                  letterSpacing: 0.5,
                }}
              >
                {TITLE_LABELS[item.id]!.text}
              </Text>
            </View>
          ) : (
            <Text style={{ color: '#64748B', fontSize: 12, fontWeight: '700' }}>None</Text>
          )}
        </View>
      ) : item.kind === 'chat_bubble' ? (
        <View style={styles.previewSlate}>
          {CHAT_BUBBLE_STYLES[item.id] ? (
            <View
              style={{
                backgroundColor: CHAT_BUBBLE_STYLES[item.id]!.bg,
                borderColor: CHAT_BUBBLE_STYLES[item.id]!.border,
                borderWidth: 1,
                borderRadius: 10,
                paddingHorizontal: 8,
                paddingVertical: 3,
              }}
            >
              <Text
                style={{
                  color: CHAT_BUBBLE_STYLES[item.id]!.textColor,
                  fontSize: 10.5,
                  fontWeight: '800',
                }}
              >
                Nice clue!
              </Text>
            </View>
          ) : (
            <Text style={{ color: '#E2E8F0', fontSize: 10.5, fontWeight: '700' }}>Classic</Text>
          )}
        </View>
      ) : item.kind === 'emoji_pack' ? (
        <View style={styles.previewEmojiStrip}>
          {(EMOJI_PACK_ITEMS[item.id] ?? [item.symbol]).slice(0, 3).map((em) => (
            <Text key={em} style={{ fontSize: 19 }}>
              {em}
            </Text>
          ))}
        </View>
      ) : item.kind === 'footstep_trail' ? (
        <View style={styles.previewSlate}>
          <View style={styles.previewTrailRow}>
            {[8, 12, 16].map((sz, idx) => {
              const hex = `#${(TRAIL_COLOR_HEX[item.id] ?? 0xffffff).toString(16).padStart(6, '0')}`;
              return (
                <View
                  key={idx}
                  style={{
                    width: sz,
                    height: sz,
                    borderRadius: sz / 2,
                    backgroundColor: hex,
                    opacity: 0.45 + idx * 0.25,
                  }}
                />
              );
            })}
          </View>
        </View>
      ) : item.kind === 'entry_effect' ? (
        <View style={[styles.previewEntryChip, { borderColor: item.accentColor }]}>
          <Text style={{ fontSize: 13 }}>{item.symbol}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>Joined!</Text>
        </View>
      ) : (
        <View style={[styles.cosmeticIcon, { backgroundColor: item.accentColor }]}>
          <Text style={styles.cosmeticEmoji}>{item.symbol}</Text>
        </View>
      )}
      <Text style={[Typography.caption, styles.cosmeticName]} numberOfLines={1}>
        {item.name}
      </Text>
      {item.animatedStyle ? (
        <Text style={styles.animTag}>ANIMATED</Text>
      ) : null}
      <AppButton
        label={equipped ? 'Equipped' : owned ? 'Equip' : `${item.price} Gold`}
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
  backdrop: { flex: 1, backgroundColor: Colors.backdrop, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    overflow: 'hidden',
    maxHeight: '88%',
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  balanceWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  goldCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  balLabel: { color: '#92400E', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  balValue: { color: '#451A03', fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  closeBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    padding: 4,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.md,
  },
  tabBtn: {
    flex: 1,
    minHeight: TouchTarget.min - 4,
    borderRadius: Radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  tabBtnActive: { backgroundColor: Colors.surface },
  tabText: { color: Colors.textSecondary },
  tabTextActive: { color: '#B45309', fontWeight: '900' },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
  },
  fbSuccess: { backgroundColor: Colors.successSoft },
  fbError: { backgroundColor: Colors.dangerSoft },
  body: { gap: Spacing.md, padding: Spacing.lg },
  adHeroCard: {
    borderRadius: 20,
    padding: Spacing.md + 2,
    gap: Spacing.md,
    borderWidth: 2,
    borderColor: '#FDE047',
  },
  adHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  adHeroTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  adIconHalo: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(253,224,71,0.18)',
    borderWidth: 1.5,
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adHeroTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  adHeroSub: { color: '#BFDBFE', fontSize: 12, fontWeight: '700' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  statusPillTxt: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  streakCardsRow: { flexDirection: 'row', gap: 8 },
  stepCard: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  stepCardActive: { borderColor: '#FDE047', backgroundColor: 'rgba(253,224,71,0.14)' },
  stepCardDone: { borderColor: '#4ADE80', backgroundColor: 'rgba(34,197,94,0.16)' },
  stepTag: { color: '#CBD5E1', fontSize: 9.5, fontWeight: '900' },
  stepCoins: { color: '#FDE047', fontSize: 15, fontWeight: '900', fontVariant: ['tabular-nums'] },
  adDisclosure: { color: '#E2E8F0', fontSize: 11, fontWeight: '600', textAlign: 'center' },
  actionCard: {
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: Spacing.md,
    gap: Spacing.sm + 2,
  },
  actionTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  iconTile: { width: 44, height: 44, borderRadius: Radii.md, alignItems: 'center', justifyContent: 'center' },
  actionCopy: { flex: 1 },
  cardTitle: { color: Colors.textPrimary },
  cardDesc: { color: Colors.textSecondary, fontWeight: '500', marginTop: 2 },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: '#FFFBEB',
    borderRadius: Radii.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  infoText: { flex: 1, color: '#78350F', fontWeight: '600', lineHeight: 17 },
  catChipRow: { gap: 8, paddingBottom: 4 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catChipActive: { backgroundColor: '#1E3A8A', borderColor: '#1E3A8A' },
  catChipTxt: { color: Colors.textSecondary, fontSize: 12, fontWeight: '800' },
  catChipTxtActive: { color: '#FDE047' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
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
  cosmeticEquipped: { borderColor: Colors.success, backgroundColor: Colors.successSoft },
  cosmeticIcon: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  cosmeticEmoji: { fontSize: 25 },
  previewSlate: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  previewBanner: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  previewBannerDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  previewBannerBar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  previewCenterBox: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTitlePill: {
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  previewEmojiStrip: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  previewTrailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  previewEntryChip: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  cosmeticName: { color: Colors.textPrimary },
  animTag: {
    color: '#6D28D9',
    backgroundColor: '#EDE9FE',
    fontSize: 9,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
});
