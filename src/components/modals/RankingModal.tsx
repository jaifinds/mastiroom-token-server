import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge, RankChip } from '@/components/ui';
import { resolveNameStyleColor, resolveTitleTag } from '@/domain/cosmeticStyles';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { LeaderboardEntry } from '@/types';

interface RankingModalProps {
  visible: boolean;
  entries: LeaderboardEntry[];
  equippedFrameId?: string;
  equippedNameStyleId?: string;
  equippedTitleId?: string;
  onClose: () => void;
}

export function RankingModal({
  visible,
  entries,
  equippedFrameId,
  equippedNameStyleId,
  equippedTitleId,
  onClose,
}: RankingModalProps) {
  const insets = useSafeAreaInsets();
  const meNameColor = equippedNameStyleId ? resolveNameStyleColor(equippedNameStyleId) : null;
  const meTitle = resolveTitleTag(equippedTitleId);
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
              <Text style={[Typography.screenTitle, styles.title]}>Jokoo Leaderboard</Text>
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
            {entries.map((entry, idx) => {
              const rowFrameId = entry.isCurrentUser
                ? equippedFrameId ?? entry.equippedCosmetics?.equippedFrameId
                : entry.equippedCosmetics?.equippedFrameId;
              const rowNameColor = entry.isCurrentUser
                ? meNameColor ??
                  (entry.equippedCosmetics?.equippedNameStyleId
                    ? resolveNameStyleColor(entry.equippedCosmetics.equippedNameStyleId)
                    : null)
                : entry.equippedCosmetics?.equippedNameStyleId
                  ? resolveNameStyleColor(entry.equippedCosmetics.equippedNameStyleId)
                  : null;
              const rowTitle = entry.isCurrentUser
                ? meTitle ?? resolveTitleTag(entry.equippedCosmetics?.equippedTitleId)
                : resolveTitleTag(entry.equippedCosmetics?.equippedTitleId);
              return (
                <View
                  key={entry.playerId}
                  style={[styles.row, entry.isCurrentUser && styles.rowCurrent]}
                >
                  <View style={[styles.posBadge, idx === 0 && styles.posGold]}>
                    <Text style={[Typography.caption, styles.posText]}>#{idx + 1}</Text>
                  </View>
                  <AvatarBadge
                    avatarId={entry.equippedCosmetics?.equippedAvatarStyleId ?? entry.avatarId}
                    frameId={rowFrameId}
                    size={38}
                    showBadge={false}
                  />
                  <View style={styles.info}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Text
                        style={[
                          Typography.bodyBold,
                          styles.name,
                          rowNameColor && rowNameColor !== '#FFFFFF'
                            ? { color: rowNameColor === '#FDE047' ? '#B45309' : rowNameColor }
                            : undefined,
                          { flexShrink: 1 },
                        ]}
                        numberOfLines={1}
                      >
                        {entry.displayName}
                        {entry.isCurrentUser ? ' (You)' : ''}
                      </Text>
                      {rowTitle ? (
                        <View
                          style={{
                            backgroundColor: rowTitle.bg,
                            borderRadius: 5,
                            paddingHorizontal: 5,
                            paddingVertical: 1,
                          }}
                        >
                          <Text style={{ color: rowTitle.fg, fontSize: 8.5, fontWeight: '900' }}>
                            {rowTitle.text}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <RankChip rank={entry.rank} compact />
                  </View>
                  <View style={styles.pointsWrap}>
                    <Text style={[Typography.bodyBold, styles.points]}>
                      {entry.rankPoints.toLocaleString()}
                    </Text>
                    <Text style={[Typography.micro, styles.wins]}>{entry.wins} wins</Text>
                  </View>
                </View>
              );
            })}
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
