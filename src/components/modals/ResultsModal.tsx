import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';
import type { LevelUpFeedback } from '@/hooks';
import type { RoundResults } from '@/types';
import MASCOT_WIN from '../../../assets/images/app_logo.png';
import MASCOT_SPY from '../../../assets/images/mascot_spy_classic.jpg';

interface ResultsModalProps {
  visible: boolean;
  results: RoundResults | null;
  localPlayerId: string;
  entryFee?: number;
  coinBalance?: number;
  statusMessage?: string | null;
  levelUpFeedback: LevelUpFeedback | null;
  isBusy: boolean;
  isInterstitialShowing: boolean;
  onPlayNextRound: () => void;
  onJoinAnotherRoom: () => void;
  onEarnCoins: () => void;
  onReturnToLobby: () => void;
}

/**
 * High-craft MastiRoom Round Outcome & Results screen featuring real brand mascots,
 * clear Spy/Civilian word comparison, strict 2x Win / 0 Loss coin summary,
 * Earn Coins ad CTA when low, and real Join Another Room / Next Round / Lobby controls.
 */
export function ResultsModal({
  visible,
  results,
  localPlayerId,
  entryFee = 0,
  coinBalance = 0,
  statusMessage = null,
  levelUpFeedback,
  isBusy,
  isInterstitialShowing,
  onPlayNextRound,
  onJoinAnotherRoom,
  onEarnCoins,
  onReturnToLobby,
}: ResultsModalProps) {
  if (!results) return null;

  const isLocalWin = results.localPlayerWon;
  const heroAsset = results.spyCaught ? MASCOT_WIN : MASCOT_SPY;
  const needsCoinsForNext = entryFee > 0 && coinBalance < entryFee;
  const headline = results.spyCaught
    ? 'Spy Caught!'
    : results.isTie
      ? 'Vote Tied — Spy Escaped!'
      : 'Spy Escaped!';

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.anchor}>
          {/* Real MastiRoom mascot medallion perched cleanly over the card */}
          <View
            style={[
              styles.mascotBadge,
              isLocalWin ? styles.mascotWinBorder : styles.mascotLossBorder,
              Shadows.hero,
            ]}
          >
            <Image source={heroAsset} style={styles.mascotImg} resizeMode="cover" />
          </View>

          <LinearGradient
            colors={
              isLocalWin
                ? ['#1E54BF', '#113A92', '#0B245E']
                : ['#3B1D5A', '#24184E', '#111827']
            }
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[styles.card, Shadows.hero]}
          >
            {/* Outcome Header */}
            <View style={styles.titleBlock}>
              <View style={[styles.resultPill, isLocalWin ? styles.pillWin : styles.pillLoss]}>
                <Text style={styles.resultPillText}>
                  {isLocalWin ? 'VICTORY • 2× PAYOUT' : 'DEFEAT • 0 COINS'}
                </Text>
              </View>
              <Text style={styles.headline}>{headline}</Text>
              <Text style={styles.subline}>
                {results.eliminatedPlayerName
                  ? `${results.eliminatedPlayerName} voted out • Spy: ${results.spyPlayerName}`
                  : `Round ${results.roundNumber} • Spy was ${results.spyPlayerName}`}
              </Text>
            </View>

            {/* Word Comparison Cards */}
            <View style={styles.wordCompare}>
              <View style={styles.wordCardCiv}>
                <Text style={styles.wordLabelCiv}>CIVILIANS</Text>
                <Text style={styles.wordValue} numberOfLines={1}>
                  {results.civilianWord}
                </Text>
              </View>
              <View style={styles.wordCardSpy}>
                <Text style={styles.wordLabelSpy}>SPY</Text>
                <Text style={styles.wordValueSpy} numberOfLines={1}>
                  {results.spyWord}
                </Text>
              </View>
            </View>

            {/* Coin & XP Outcome Strip (Strict 2x Win / 0 Loss) */}
            <View style={[styles.rewardStrip, !isLocalWin && styles.rewardStripZero]}>
              <Ionicons
                name={isLocalWin ? 'sparkles' : 'wallet-outline'}
                size={18}
                color={isLocalWin ? '#FEF08A' : '#FCA5A5'}
              />
              <Text style={styles.rewardAmount}>
                {results.localPlayerReward > 0
                  ? `+${results.localPlayerReward} Coins`
                  : '0 Coins'}
              </Text>
              <Text style={styles.rewardDivider}>•</Text>
              <Text style={styles.rewardXp}>+{results.localPlayerXpEarned} EXP</Text>
              {needsCoinsForNext || !isLocalWin ? (
                <Pressable
                  onPress={onEarnCoins}
                  accessibilityRole="button"
                  style={styles.earnChip}
                >
                  <Ionicons name="videocam" size={12} color="#451A03" />
                  <Text style={styles.earnChipText}>Watch Ad</Text>
                </Pressable>
              ) : null}
            </View>

            {levelUpFeedback ? (
              <View style={styles.levelUpBar}>
                <Ionicons name="arrow-up-circle" size={16} color="#FEF08A" />
                <Text style={styles.levelUpText}>
                  LEVEL UP! Lv.{levelUpFeedback.previousLevel} → Lv.{levelUpFeedback.newLevel}
                </Text>
              </View>
            ) : null}

            {/* Scrollable Player Word & Vote Breakdown */}
            <ScrollView style={styles.listScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.playerList}>
                {results.playerReveals.map((entry) => (
                  <View
                    key={entry.playerId}
                    style={[
                      styles.playerRow,
                      entry.isSpy && styles.playerRowSpy,
                      entry.playerId === localPlayerId && styles.playerRowLocal,
                    ]}
                  >
                    <AvatarBadge avatarId={entry.avatarId} size={32} showBadge={false} />
                    <View style={styles.playerInfo}>
                      <Text style={styles.playerName} numberOfLines={1}>
                        {entry.displayName}
                        {entry.playerId === localPlayerId ? ' (You)' : ''}
                      </Text>
                      <Text style={styles.playerWord} numberOfLines={1}>
                        {entry.word}
                      </Text>
                    </View>
                    <View style={styles.rowRight}>
                      {entry.isSpy ? (
                        <View style={styles.spyStamp}>
                          <Text style={styles.spyStampText}>SPY</Text>
                        </View>
                      ) : null}
                      <Text style={styles.voteMeta}>
                        {entry.votesReceived}v • {entry.coinReward > 0 ? `+${entry.coinReward}c` : '0c'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>

            {/* Who-voted-for-whom breakdown for post-match banter */}
            {results.votes.length > 0 ? (
              <View style={styles.voteBreakdownWrap}>
                <Text style={styles.voteBreakdownTitle}>VOTE BREAKDOWN</Text>
                <View style={styles.voteChips}>
                  {results.votes.slice(0, 6).map((v) => (
                    <View key={`${v.voterId}-${v.targetId}`} style={styles.voteChip}>
                      <Text style={styles.voteChipText} numberOfLines={1}>
                        {v.voterName} → {v.targetName}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {statusMessage ? (
              <View style={styles.statusBanner}>
                <Ionicons name="information-circle" size={16} color="#FEF08A" />
                <Text style={styles.statusText} numberOfLines={3}>
                  {statusMessage}
                </Text>
              </View>
            ) : null}

            {/* Primary & Secondary Actions */}
            <View style={styles.primaryActions}>
              <Pressable
                onPress={needsCoinsForNext ? onEarnCoins : onPlayNextRound}
                disabled={isBusy || isInterstitialShowing}
                accessibilityRole="button"
                style={[styles.nextBtnWrap, Shadows.button, (isBusy || isInterstitialShowing) && { opacity: 0.6 }]}
              >
                <LinearGradient
                  colors={needsCoinsForNext ? ['#FDE047', '#F59E0B'] : ['#22C55E', '#15803D']}
                  style={styles.nextBtn}
                >
                  <Ionicons
                    name={needsCoinsForNext ? 'videocam' : 'play'}
                    size={17}
                    color={needsCoinsForNext ? '#451A03' : '#FFFFFF'}
                  />
                  <Text style={[styles.nextBtnText, needsCoinsForNext && { color: '#451A03' }]}>
                    {needsCoinsForNext
                      ? `Watch Ad (Need ${entryFee}c)`
                      : entryFee > 0
                        ? `Next Round (${entryFee}c)`
                        : 'Next Round'}
                  </Text>
                </LinearGradient>
              </Pressable>
            </View>

            <View style={styles.secondaryActions}>
              <Pressable
                onPress={onJoinAnotherRoom}
                disabled={isBusy}
                accessibilityRole="button"
                style={styles.secBtn}
              >
                <Ionicons name="swap-horizontal" size={16} color="#BAE6FD" />
                <Text style={styles.secBtnText}>Join Another Room</Text>
              </Pressable>

              <Pressable
                onPress={onReturnToLobby}
                disabled={isBusy}
                accessibilityRole="button"
                style={styles.secBtn}
              >
                <Ionicons name="home-outline" size={16} color="#E2E8F0" />
                <Text style={styles.secBtnText}>Lobby</Text>
              </Pressable>
            </View>
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4,12,38,0.8)',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xl,
  },
  anchor: {
    position: 'relative',
    paddingTop: 42,
    maxHeight: '94%',
  },
  mascotBadge: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3.5,
    overflow: 'hidden',
    backgroundColor: '#1141A5',
    zIndex: 10,
  },
  mascotWinBorder: { borderColor: '#FDE047' },
  mascotLossBorder: { borderColor: '#FCA5A5' },
  mascotImg: { width: '100%', height: '100%' },
  card: {
    borderRadius: 26,
    borderWidth: 2,
    borderColor: 'rgba(253,224,71,0.5)',
    paddingHorizontal: Spacing.md + 2,
    paddingTop: 48,
    paddingBottom: Spacing.lg,
    gap: 10,
  },
  titleBlock: { alignItems: 'center', gap: 3 },
  resultPill: {
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  pillWin: { backgroundColor: 'rgba(34,197,94,0.28)', borderWidth: 1, borderColor: '#4ADE80' },
  pillLoss: { backgroundColor: 'rgba(239,68,68,0.28)', borderWidth: 1, borderColor: '#FCA5A5' },
  resultPillText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  headline: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', textAlign: 'center' },
  subline: { color: '#BAE6FD', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  wordCompare: { flexDirection: 'row', gap: 8 },
  wordCardCiv: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(125,211,252,0.4)',
    borderRadius: Radii.md,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  wordCardSpy: {
    flex: 1,
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(252,165,165,0.45)',
    borderRadius: Radii.md,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  wordLabelCiv: { color: '#7DD3FC', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.7 },
  wordLabelSpy: { color: '#FCA5A5', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.7 },
  wordValue: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900', marginTop: 1 },
  wordValueSpy: { color: '#FEE2E2', fontSize: 14.5, fontWeight: '900', marginTop: 1 },
  rewardStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(250,204,21,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.45)',
    borderRadius: Radii.pill,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  rewardStripZero: {
    backgroundColor: 'rgba(239,68,68,0.16)',
    borderColor: 'rgba(252,165,165,0.4)',
  },
  rewardAmount: { color: '#FEF08A', fontSize: 13.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  rewardDivider: { color: 'rgba(255,255,255,0.4)' },
  rewardXp: { color: '#E0F2FE', fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  earnChip: {
    marginLeft: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FDE047',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  earnChipText: { color: '#451A03', fontSize: 10.5, fontWeight: '900' },
  levelUpBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(56,189,248,0.2)',
    borderRadius: Radii.md,
    paddingVertical: 5,
  },
  levelUpText: { color: '#FEF08A', fontSize: 11.5, fontWeight: '900' },
  listScroll: { maxHeight: 196 },
  playerList: { gap: 6 },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: Radii.md,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  playerRowSpy: {
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderColor: 'rgba(252,165,165,0.4)',
  },
  playerRowLocal: { borderColor: '#7DD3FC' },
  playerInfo: { flex: 1 },
  playerName: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  playerWord: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },
  rowRight: { alignItems: 'flex-end', gap: 2 },
  spyStamp: {
    backgroundColor: Colors.danger,
    borderRadius: Radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  spyStampText: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '900' },
  voteMeta: {
    ...Typography.micro,
    color: '#E0F2FE',
    fontVariant: ['tabular-nums'],
  },
  voteBreakdownWrap: {
    backgroundColor: 'rgba(15,23,42,0.34)',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.22)',
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 4,
  },
  voteBreakdownTitle: {
    color: '#93C5FD',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  voteChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  voteChip: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  voteChipText: {
    color: '#E0F2FE',
    fontSize: 10.5,
    fontWeight: '700',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245,158,11,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.55)',
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  statusText: {
    flex: 1,
    color: '#FEF9C3',
    fontSize: 11.5,
    fontWeight: '700',
  },
  primaryActions: { width: '100%', marginTop: 2 },
  nextBtnWrap: { borderRadius: Radii.pill, overflow: 'hidden' },
  nextBtn: {
    minHeight: 48,
    borderRadius: Radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.65)',
  },
  nextBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  secondaryActions: { flexDirection: 'row', gap: 8 },
  secBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  secBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
