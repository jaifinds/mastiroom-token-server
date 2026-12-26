import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, AvatarBadge, BannerAdSlot } from '@/components/ui';
import { BrandEmblem } from '@/components/ui/BrandEmblem';
import { STAKES_CONFIG, SPY_QUEUE_OPTIONS, SPY_VARIANT_OPTIONS } from '@/constants';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { StakeTier } from '@/types';

import CLASSIC_MASCOT from '../../assets/images/mascot_spy_classic.jpg';
import WORDLESS_MASCOT from '../../assets/images/mascot_spy_wordless.jpg';

interface ModeSelectScreenProps {
  coinBalance: number;
  isJoining: boolean;
  playerAvatarId?: string;
  playerDpUri?: string | null;
  onBack: () => void;
  onStartModeWithStake: (isWordlessSpy: boolean, stake: StakeTier) => void;
  onEarnCoins: () => void;
  onOpenSearchRoom: () => void;
  onOpenCreateRoom: () => void;
  onOpenSubmitWords: () => void;
}

/**
 * Graphic-rich MastiRoom Deduction Lobby matching UI reference 2:
 * - Bold 3D illustrated MastiRoom crest shield logo.
 * - Glossy bevelled Gold "Who's the Spy" & Cyan "Wordless Spy" buttons with original spy mascots.
 * - Two-column bevelled "Search Room" & "Create Room" buttons.
 * - Full-width "Gold Reward — Contribute Questions to the game" banner.
 */
export function ModeSelectScreen({
  coinBalance,
  isJoining,
  playerAvatarId = 'av-sky',
  playerDpUri = null,
  onBack,
  onStartModeWithStake,
  onEarnCoins,
  onOpenSearchRoom,
  onOpenCreateRoom,
  onOpenSubmitWords,
}: ModeSelectScreenProps) {
  const [selectedWordless, setSelectedWordless] = useState<boolean | null>(null);
  const [selectedQueue, setSelectedQueue] = useState<StakeTier>('classic');
  const adConfig = services.ads.getAdUnitConfig();
  const [wordOpt, wordlessOpt] = SPY_VARIANT_OPTIONS;

  const handleStakePick = (stake: StakeTier) => {
    if (selectedWordless === null) return;
    const fee = STAKES_CONFIG[stake].entryFee;
    if (coinBalance < fee) return;
    const wordless = selectedWordless;
    setSelectedWordless(null);
    onStartModeWithStake(wordless, stake);
  };

  return (
    <LinearGradient
      colors={['#2844B8', '#1F3AA8', '#1C2658']}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.root}
    >
      {/* Subtle twilight skyline silhouette */}
      <View style={styles.skyline} pointerEvents="none">
        <View style={[styles.bldg, { left: -4, width: 48, height: 100 }]} />
        <View style={[styles.bldg, { left: 38, width: 40, height: 138 }]} />
        <View style={[styles.bldg, { left: 74, width: 52, height: 82 }]} />
        <View style={[styles.bldg, { right: 82, width: 46, height: 112 }]} />
        <View style={[styles.bldg, { right: 34, width: 54, height: 146 }]} />
        <View style={[styles.bldg, { right: -6, width: 44, height: 96 }]} />
      </View>

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        {/* Top Bar matching reference 2 */}
        <View style={styles.topBar}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back to Home"
            style={[styles.goldBackWrap, Shadows.button]}
          >
            <LinearGradient
              colors={['#FFD54F', '#F59E0B']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.goldBackBtn}
            >
              <Ionicons name="chevron-back" size={22} color="#5B3800" />
            </LinearGradient>
          </Pressable>

          <View style={styles.centerWallet}>
            <AvatarBadge avatarId={playerAvatarId} dpUri={playerDpUri} size={34} showBadge={false} />
            <View style={styles.coinBar}>
              <Ionicons name="sparkles" size={14} color="#FDE047" />
              <Text style={styles.coinText}>{coinBalance.toLocaleString()}</Text>
              <Pressable onPress={onEarnCoins} style={styles.plusBtn} accessibilityLabel="Add coins">
                <Ionicons name="add" size={15} color="#5B3800" />
              </Pressable>
            </View>
          </View>

          <Pressable onPress={onOpenSubmitWords} style={styles.topIcon} accessibilityLabel="Contribute words">
            <Ionicons name="help-circle" size={24} color="#E0F2FE" />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Clean Jokoo Play-Token Crest */}
          <View style={styles.logoWrap}>
            <BrandEmblem size={88} />
            <Text
              style={{
                color: '#FDE047',
                fontSize: 28,
                fontWeight: '900',
                letterSpacing: 1.5,
                marginTop: 6,
                textShadowColor: 'rgba(6, 24, 72, 0.55)',
                textShadowOffset: { width: 0, height: 2 },
                textShadowRadius: 5,
              }}
            >
              JOKOO
            </Text>
          </View>

          {/* Unranked vs Ranked Queue Selector */}
          <View style={styles.queueToggleWrap}>
            {SPY_QUEUE_OPTIONS.map((q) => {
              const active = selectedQueue === q.id;
              return (
                <Pressable
                  key={q.id}
                  onPress={() => setSelectedQueue(q.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${q.label} queue`}
                  style={[styles.queuePill, active && styles.queuePillActive]}
                >
                  <Ionicons
                    name={q.id === 'ranked' ? 'trophy' : 'game-controller'}
                    size={16}
                    color={active ? '#451A03' : '#E0F2FE'}
                  />
                  <Text style={[styles.queueText, active && styles.queueTextActive]}>
                    {q.label} ({STAKES_CONFIG[q.id].entryFee} Coins)
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Two Glossy Mode Buttons: Word & Wordless */}
          <View style={styles.modesWrap}>
            <Pressable
              onPress={() => {
                const fee = STAKES_CONFIG[selectedQueue].entryFee;
                if (coinBalance < fee) {
                  setSelectedWordless(false);
                  return;
                }
                onStartModeWithStake(false, selectedQueue);
              }}
              disabled={isJoining}
              accessibilityRole="button"
              accessibilityLabel="Select Word mode"
              style={({ pressed }) => [
                styles.bevelOuterGold,
                Shadows.hero,
                { opacity: isJoining ? 0.65 : pressed ? 0.93 : 1 },
              ]}
            >
              <LinearGradient
                colors={['#FFD95E', '#F5A623', '#D97706']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.modeCard}
              >
                <View style={styles.mascotCircleGold}>
                  <Image source={CLASSIC_MASCOT} style={styles.mascotImg} resizeMode="cover" />
                </View>
                <View style={styles.modeCopy}>
                  <Text style={styles.modeTitleGold}>{wordOpt.title}</Text>
                  <Text style={styles.modeSubGold}>{wordOpt.subtitle}</Text>
                </View>
                <View style={styles.sheriffBadge}>
                  <Ionicons name="star" size={18} color="#92400E" />
                </View>
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={() => {
                const fee = STAKES_CONFIG[selectedQueue].entryFee;
                if (coinBalance < fee) {
                  setSelectedWordless(true);
                  return;
                }
                onStartModeWithStake(true, selectedQueue);
              }}
              disabled={isJoining}
              accessibilityRole="button"
              accessibilityLabel="Select Wordless mode"
              style={({ pressed }) => [
                styles.bevelOuterCyan,
                Shadows.hero,
                { opacity: isJoining ? 0.65 : pressed ? 0.93 : 1 },
              ]}
            >
              <LinearGradient
                colors={['#6CE5FF', '#29B6F6', '#0284C7']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.modeCard}
              >
                <View style={styles.mascotCircleCyan}>
                  <Image source={WORDLESS_MASCOT} style={styles.mascotImg} resizeMode="cover" />
                </View>
                <View style={styles.modeCopy}>
                  <Text style={styles.modeTitleCyan}>{wordlessOpt.title}</Text>
                  <Text style={styles.modeSubCyan}>{wordlessOpt.subtitle}</Text>
                </View>
                <Text style={styles.bigQ}>?</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {/* Two-Column Bevelled Action Buttons */}
          <View style={styles.roomRow}>
            <Pressable
              onPress={onOpenSearchRoom}
              disabled={isJoining}
              style={({ pressed }) => [styles.blueBtnOuter, Shadows.button, { opacity: pressed ? 0.9 : 1 }]}
            >
              <LinearGradient
                colors={['#4DA8FF', '#1D74F5', '#1550C4']}
                style={styles.blueBtnInner}
              >
                <Ionicons name="search" size={22} color="#FDE047" />
                <Text style={styles.blueBtnText}>Search{'\n'}Room</Text>
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={onOpenCreateRoom}
              disabled={isJoining}
              style={({ pressed }) => [styles.blueBtnOuter, Shadows.button, { opacity: pressed ? 0.9 : 1 }]}
            >
              <LinearGradient
                colors={['#4DA8FF', '#1D74F5', '#1550C4']}
                style={styles.blueBtnInner}
              >
                <Ionicons name="home" size={22} color="#FDE68A" />
                <Text style={styles.blueBtnText}>Create{'\n'}Room</Text>
              </LinearGradient>
            </Pressable>
          </View>

          {/* Full-Width Gold Reward Banner */}
          <Pressable
            onPress={onOpenSubmitWords}
            style={({ pressed }) => [
              styles.contributeOuter,
              Shadows.floating,
              { opacity: pressed ? 0.92 : 1 },
            ]}
          >
            <LinearGradient
              colors={['#3A8DF5', '#1A5AC9', '#0E3F9C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.contributeInner}
            >
              <View style={styles.giftBadge}>
                <Ionicons name="gift" size={24} color="#D97706" />
              </View>
              <View style={styles.contributeCopy}>
                <Text style={styles.contributeTitle}>Gold Reward</Text>
                <Text style={styles.contributeSub}>
                  Contribute Questions to the game
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#FDE68A" />
            </LinearGradient>
          </Pressable>
        </ScrollView>

        <View style={styles.adWrap}>
          <BannerAdSlot unitId={adConfig.bannerUnitId} isTestMode={adConfig.isTestMode} />
        </View>

        {/* EXACT 2 STAKES MODAL: Classic (5) | Ranked (10) */}
        <Modal
          visible={selectedWordless !== null}
          transparent
          animationType="fade"
          statusBarTranslucent
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.stakeCard, Shadows.hero]}>
              <View style={styles.stakeHeader}>
                <Text style={[Typography.screenTitle, styles.stakeTitle]}>
                  {selectedWordless ? 'Wordless Spy — Stake' : "Who's the Spy — Stake"}
                </Text>
                <Pressable
                  onPress={() => setSelectedWordless(null)}
                  accessibilityRole="button"
                  style={styles.closeBtn}
                >
                  <Ionicons name="close" size={22} color={Colors.textSecondary} />
                </Pressable>
              </View>

              <Text style={[Typography.caption, styles.stakeBalance]}>
                Your Balance: {coinBalance.toLocaleString()} coins
              </Text>

              {SPY_QUEUE_OPTIONS.map((queue) => {
                const tier = queue.id;
                const cfg = STAKES_CONFIG[tier];
                const affordable = coinBalance >= cfg.entryFee;
                return (
                  <Pressable
                    key={tier}
                    onPress={() => {
                      if (affordable) {
                        handleStakePick(tier);
                      } else {
                        setSelectedWordless(null);
                        onEarnCoins();
                      }
                    }}
                    style={({ pressed }) => [
                      styles.stakeOption,
                      tier === 'ranked' && styles.stakeOptionRanked,
                      { opacity: pressed ? 0.92 : 1 },
                    ]}
                  >
                    <View
                      style={[
                        styles.stakeIcon,
                        { backgroundColor: tier === 'ranked' ? Colors.goldSoft : Colors.primarySoft },
                      ]}
                    >
                      <Ionicons
                        name={tier === 'ranked' ? 'trophy' : 'mic'}
                        size={22}
                        color={tier === 'ranked' ? Colors.goldDark : Colors.primaryDark}
                      />
                    </View>
                    <View style={styles.stakeCopy}>
                      <Text style={[Typography.cardTitle, styles.stakeName]}>{queue.label}</Text>
                      <Text style={[Typography.caption, styles.stakeSub]}>
                        {affordable
                          ? queue.subtitle
                          : `Need ${cfg.entryFee} Coins — tap to Earn Coins`}
                      </Text>
                    </View>
                    <View style={styles.feePill}>
                      <Text style={styles.feeText}>
                        {affordable ? `${cfg.entryFee} Coins` : 'GET'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}

              {coinBalance < STAKES_CONFIG.ranked.entryFee ? (
                <AppButton
                  label="Earn Coins (Watch Ad Streak)"
                  variant="gold"
                  fullWidth
                  compact
                  onPress={() => {
                    setSelectedWordless(null);
                    onEarnCoins();
                  }}
                />
              ) : null}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1 },
  skyline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 50,
    height: 150,
    opacity: 0.22,
  },
  bldg: {
    position: 'absolute',
    bottom: 0,
    backgroundColor: '#3B2F63',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
  },
  goldBackWrap: { borderRadius: 12 },
  goldBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFF8E1',
    borderBottomWidth: 3,
    borderBottomColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerWallet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  coinBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.52)',
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.5)',
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
  },
  coinText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  plusBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FACC15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    gap: Spacing.md,
  },
  logoWrap: {
    alignItems: 'center',
    marginTop: 2,
    marginBottom: -4,
  },
  logoImg: {
    width: '92%',
    height: 180,
    borderRadius: 20,
  },
  modesWrap: { gap: Spacing.md },
  queueToggleWrap: {
    flexDirection: 'row',
    backgroundColor: 'rgba(15,23,42,0.46)',
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    padding: 4,
    gap: 6,
  },
  queuePill: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  queuePillActive: {
    backgroundColor: '#FDE047',
  },
  queueText: {
    color: '#E0F2FE',
    fontSize: 12.5,
    fontWeight: '800',
  },
  queueTextActive: {
    color: '#451A03',
  },
  bevelOuterGold: {
    borderRadius: 26,
    borderWidth: 2,
    borderColor: '#FFFBEB',
    borderBottomWidth: 5,
    borderBottomColor: '#B45309',
    overflow: 'hidden',
  },
  bevelOuterCyan: {
    borderRadius: 26,
    borderWidth: 2,
    borderColor: '#E0F2FE',
    borderBottomWidth: 5,
    borderBottomColor: '#0369A1',
    overflow: 'hidden',
  },
  modeCard: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    gap: Spacing.md,
  },
  mascotCircleGold: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2.5,
    borderColor: '#FFFBEB',
    overflow: 'hidden',
    backgroundColor: '#F5A623',
  },
  mascotCircleCyan: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2.5,
    borderColor: '#E0F2FE',
    overflow: 'hidden',
    backgroundColor: '#29B6F6',
  },
  mascotImg: {
    width: '100%',
    height: '100%',
  },
  modeCopy: { flex: 1, gap: 2 },
  modeTitleGold: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    textShadowColor: 'rgba(120,53,15,0.55)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  modeSubGold: {
    color: '#FEF3C7',
    fontSize: 11.5,
    fontWeight: '800',
  },
  modeTitleCyan: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    textShadowColor: 'rgba(3,105,161,0.55)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  modeSubCyan: {
    color: '#E0F2FE',
    fontSize: 12,
    fontWeight: '800',
  },
  sheriffBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FDE68A',
    borderWidth: 2,
    borderColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigQ: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 32,
    fontWeight: '900',
    paddingRight: 6,
  },
  roomRow: { flexDirection: 'row', gap: Spacing.md },
  blueBtnOuter: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#BAE6FD',
    borderBottomWidth: 5,
    borderBottomColor: '#1E3A8A',
    overflow: 'hidden',
  },
  blueBtnInner: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: Spacing.sm,
  },
  blueBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 17,
  },
  contributeOuter: {
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#93C5FD',
    borderBottomWidth: 4,
    borderBottomColor: '#1E3A8A',
    overflow: 'hidden',
  },
  contributeInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 11,
  },
  giftBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    borderWidth: 2,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contributeCopy: { flex: 1 },
  contributeTitle: {
    color: '#FEF08A',
    fontSize: 16.5,
    fontWeight: '900',
  },
  contributeSub: {
    color: '#E0F2FE',
    fontSize: 11.5,
    fontWeight: '700',
  },
  adWrap: {
    paddingHorizontal: Spacing.md,
    paddingBottom: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  stakeCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  stakeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  stakeTitle: { color: Colors.textPrimary, fontSize: 18, flex: 1 },
  closeBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stakeBalance: { color: Colors.goldDark, fontVariant: ['tabular-nums'] },
  stakeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.lg,
    padding: Spacing.md,
  },
  stakeOptionRanked: {
    borderColor: Colors.gold,
    backgroundColor: '#FFFBF0',
  },
  stakeIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stakeCopy: { flex: 1 },
  stakeName: { color: Colors.textPrimary },
  stakeSub: { color: Colors.textSecondary, fontWeight: '500' },
  feePill: {
    backgroundColor: Colors.gold,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
  },
  feeText: { color: '#5B3800', fontWeight: '900', fontVariant: ['tabular-nums'] },
});
