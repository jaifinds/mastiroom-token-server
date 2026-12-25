import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, AvatarBadge } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';
import type { LevelUpFeedback } from '@/hooks';
import type { RoundResults } from '@/types';

interface ResultsModalProps {
  visible: boolean;
  results: RoundResults | null;
  localPlayerId: string;
  levelUpFeedback: LevelUpFeedback | null;
  isBusy: boolean;
  isInterstitialShowing: boolean;
  onPlayNextRound: () => void;
  onReturnToLobby: () => void;
}

export function ResultsModal({
  visible,
  results,
  localPlayerId,
  levelUpFeedback,
  isBusy,
  isInterstitialShowing,
  onPlayNextRound,
  onReturnToLobby,
}: ResultsModalProps) {
  if (!results) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, Shadows.hero]}>
          {/* Outcome Header */}
          <View
            style={[
              styles.banner,
              results.spyCaught ? styles.bannerWin : styles.bannerSpyWin,
            ]}
          >
            <Ionicons
              name={results.spyCaught ? 'shield-checkmark' : 'alert-circle'}
              size={28}
              color={results.spyCaught ? Colors.successDark : Colors.dangerDark}
            />
            <View style={styles.bannerCopy}>
              <Text
                style={[
                  Typography.screenTitle,
                  { color: results.spyCaught ? Colors.successDark : Colors.dangerDark },
                ]}
              >
                {results.spyCaught ? 'Spy Caught!' : results.isTie ? 'Vote Tied — Spy Escaped!' : 'Spy Escaped!'}
              </Text>
              <Text style={[Typography.caption, styles.bannerSub]}>
                {results.spyPlayerName} was the Spy • Round {results.roundNumber}
              </Text>
            </View>
          </View>

          {/* Word Comparison */}
          <View style={styles.wordCompare}>
            <View style={styles.wordBox}>
              <Text style={[Typography.micro, styles.wordTagCiv]}>CIVILIANS</Text>
              <Text style={[Typography.bodyBold, styles.wordVal]}>{results.civilianWord}</Text>
            </View>
            <View style={[styles.wordBox, styles.wordBoxSpy]}>
              <Text style={[Typography.micro, styles.wordTagSpy]}>SPY</Text>
              <Text style={[Typography.bodyBold, styles.wordValSpy]}>{results.spyWord}</Text>
            </View>
          </View>

          {/* Local Reward Highlight */}
          <View style={styles.rewardRow}>
            <Ionicons name="sparkles" size={16} color={Colors.goldDark} />
            <Text style={[Typography.bodyBold, styles.rewardText]}>
              +{results.localPlayerReward} coins • +{results.localPlayerXpEarned} EXP
            </Text>
            <Text style={[Typography.caption, styles.rewardTag]}>
              {results.localPlayerWon ? 'VICTORY' : 'ROUND BONUS'}
            </Text>
          </View>

          {levelUpFeedback ? (
            <View style={styles.levelUpBanner}>
              <Ionicons name="arrow-up-circle" size={18} color={Colors.primaryDark} />
              <Text style={[Typography.caption, styles.levelUpText]}>
                LEVEL UP! Lv.{levelUpFeedback.previousLevel} → Lv.{levelUpFeedback.newLevel}
              </Text>
            </View>
          ) : null}

          {/* Player Word & Vote Breakdown */}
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
                  <AvatarBadge avatarId={entry.avatarId} size={34} showBadge={false} />
                  <View style={styles.playerInfo}>
                    <Text style={[Typography.bodyBold, styles.playerName]} numberOfLines={1}>
                      {entry.displayName}
                      {entry.playerId === localPlayerId ? ' (You)' : ''}
                    </Text>
                    <Text style={[Typography.caption, styles.playerWord]} numberOfLines={1}>
                      Word: {entry.word}
                    </Text>
                  </View>
                  <View style={styles.rowRight}>
                    {entry.isSpy ? (
                      <View style={styles.spyPill}>
                        <Text style={[Typography.micro, styles.spyPillText]}>SPY</Text>
                      </View>
                    ) : null}
                    <Text style={[Typography.caption, styles.voteCount]}>
                      {entry.votesReceived} vote{entry.votesReceived === 1 ? '' : 's'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {results.votes.length > 0 ? (
              <View style={styles.voteBreakdown}>
                <Text style={[Typography.micro, styles.breakdownTitle]}>VOTE BREAKDOWN</Text>
                {results.votes.map((v) => (
                  <Text key={v.voterId} style={[Typography.caption, styles.breakdownLine]}>
                    {v.voterName} → {v.targetName}
                  </Text>
                ))}
              </View>
            ) : null}
          </ScrollView>

          {isInterstitialShowing ? (
            <Text style={[Typography.micro, styles.adNotice]}>
              Showing post-match test interstitial ad (AdMob test ID)...
            </Text>
          ) : null}

          <View style={styles.actions}>
            <AppButton
              label="Return to Lobby"
              variant="secondary"
              disabled={isBusy}
              onPress={onReturnToLobby}
              style={styles.flexBtn}
            />
            <AppButton
              label="Play Next Round"
              variant="primary"
              loading={isBusy}
              onPress={onPlayNextRound}
              style={styles.flexBtn}
            />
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
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xl,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
    maxHeight: '90%',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderWidth: 1,
  },
  bannerWin: {
    backgroundColor: Colors.successSoft,
    borderColor: '#9CE7C6',
  },
  bannerSpyWin: {
    backgroundColor: Colors.dangerSoft,
    borderColor: '#F5B5B5',
  },
  bannerCopy: {
    flex: 1,
  },
  bannerSub: {
    color: Colors.textSecondary,
    marginTop: 2,
  },
  wordCompare: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  wordBox: {
    flex: 1,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.md,
    padding: Spacing.sm + 2,
    alignItems: 'center',
  },
  wordBoxSpy: {
    backgroundColor: Colors.dangerSoft,
  },
  wordTagCiv: {
    color: Colors.primaryDark,
  },
  wordTagSpy: {
    color: Colors.dangerDark,
  },
  wordVal: {
    color: Colors.textPrimary,
    marginTop: 2,
  },
  wordValSpy: {
    color: Colors.dangerDark,
    marginTop: 2,
  },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.goldSoft,
    borderWidth: 1,
    borderColor: Colors.goldLight,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  rewardText: {
    flex: 1,
    color: '#623C00',
    fontVariant: ['tabular-nums'],
  },
  rewardTag: {
    color: Colors.goldDark,
  },
  levelUpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primarySoft,
    borderWidth: 1,
    borderColor: Colors.primaryLight,
    borderRadius: Radii.md,
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
  },
  levelUpText: {
    color: Colors.primaryDark,
    fontWeight: '800',
  },
  listScroll: {
    maxHeight: 230,
  },
  playerList: {
    gap: 6,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 2,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  playerRowSpy: {
    backgroundColor: '#FFF5F5',
    borderColor: '#F6C2C2',
  },
  playerRowLocal: {
    borderColor: Colors.primaryLight,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    color: Colors.textPrimary,
    fontSize: 13,
  },
  playerWord: {
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  spyPill: {
    backgroundColor: Colors.danger,
    borderRadius: Radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  spyPillText: {
    color: Colors.textInverse,
    fontSize: 9,
  },
  voteCount: {
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  voteBreakdown: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    gap: 2,
  },
  breakdownTitle: {
    color: Colors.textMuted,
    marginBottom: 2,
  },
  breakdownLine: {
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  adNotice: {
    color: Colors.goldDark,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
});
