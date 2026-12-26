import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge, RankChip } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { LeaderboardEntry } from '@/types';

interface RankingModalProps {
  visible: boolean;
  entries: LeaderboardEntry[];
  onClose: () => void;
}

export function RankingModal({ visible, entries, onClose }: RankingModalProps) {
  const insets = useSafeAreaInsets();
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
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="trophy" size={22} color={Colors.goldDark} />
              <Text style={[Typography.screenTitle, styles.title]}>MastiRoom Leaderboard</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close leaderboard"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
            {entries.map((entry, idx) => (
              <View
                key={entry.playerId}
                style={[styles.row, entry.isCurrentUser && styles.rowCurrent]}
              >
                <View style={[styles.posBadge, idx === 0 && styles.posGold]}>
                  <Text style={[Typography.caption, styles.posText]}>#{idx + 1}</Text>
                </View>
                <AvatarBadge avatarId={entry.avatarId} size={38} showBadge={false} />
                <View style={styles.info}>
                  <Text style={[Typography.bodyBold, styles.name]} numberOfLines={1}>
                    {entry.displayName}
                    {entry.isCurrentUser ? ' (You)' : ''}
                  </Text>
                  <RankChip rank={entry.rank} compact />
                </View>
                <View style={styles.pointsWrap}>
                  <Text style={[Typography.bodyBold, styles.points]}>
                    {entry.rankPoints.toLocaleString()}
                  </Text>
                  <Text style={[Typography.micro, styles.wins]}>{entry.wins} wins</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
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
    maxHeight: '78%',
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    padding: Spacing.sm + 2,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  rowCurrent: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primaryLight,
  },
  posBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posGold: {
    backgroundColor: Colors.goldSoft,
    borderWidth: 1,
    borderColor: Colors.gold,
  },
  posText: {
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  info: {
    flex: 1,
    gap: 3,
  },
  name: {
    color: Colors.textPrimary,
  },
  pointsWrap: {
    alignItems: 'flex-end',
  },
  points: {
    color: Colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  wins: {
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
