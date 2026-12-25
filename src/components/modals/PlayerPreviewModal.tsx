import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge, RankChip, XpProgressBar } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { RoomPlayer } from '@/types';

interface PlayerPreviewModalProps {
  visible: boolean;
  player: RoomPlayer | null;
  /** Passed ONLY when previewing the local player's own EXP bar */
  localXp?: number;
  onClose: () => void;
}

function formatGenderLabel(gender?: string | null): string {
  if (!gender) return 'Not set';
  if (gender === 'male') return 'Male';
  if (gender === 'female') return 'Female';
  if (gender === 'non_binary') return 'Non-binary';
  if (gender === 'prefer_not_to_say') return 'Prefer not to say';
  return gender;
}

/**
 * Compact public-profile preview card opened by tapping any player's DP.
 * PRIVACY INVARIANT: Shows ONLY public fields (Name, DP, Level/EXP, Gender, Rank,
 * Player Tag, computed Age). Exact DOB, email, phone, auth tokens, Spy role, and
 * secret words are NEVER passed to or rendered by this component.
 */
export function PlayerPreviewModal({
  visible,
  player,
  localXp,
  onClose,
}: PlayerPreviewModalProps) {
  if (!player) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.card, Shadows.hero]} onPress={(e) => e.stopPropagation()}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close player preview"
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={20} color={Colors.textSecondary} />
          </Pressable>

          <AvatarBadge
            avatarId={player.avatarId}
            dpUri={player.dpUri}
            badgeId={player.badgeId}
            size={68}
            level={player.level}
          />

          <Text style={[Typography.screenTitle, styles.name]} numberOfLines={1}>
            {player.displayName}
          </Text>

          <View style={styles.badgeRow}>
            <RankChip rank={player.rank} />
            {player.playerTag ? (
              <View style={styles.tagPill}>
                <Text style={[Typography.micro, styles.tagText]}>{player.playerTag}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={[Typography.micro, styles.metaLabel]}>LEVEL</Text>
              <Text style={[Typography.bodyBold, styles.metaValue]}>Lv.{player.level}</Text>
            </View>
            <View style={styles.metaDivider} />
            <View style={styles.metaItem}>
              <Text style={[Typography.micro, styles.metaLabel]}>AGE</Text>
              <Text style={[Typography.bodyBold, styles.metaValue]}>
                {player.age !== null && player.age !== undefined ? `${player.age}` : '—'}
              </Text>
            </View>
            <View style={styles.metaDivider} />
            <View style={styles.metaItem}>
              <Text style={[Typography.micro, styles.metaLabel]}>GENDER</Text>
              <Text style={[Typography.caption, styles.metaValue]} numberOfLines={1}>
                {formatGenderLabel(player.gender)}
              </Text>
            </View>
          </View>

          {localXp !== undefined ? (
            <View style={styles.xpWrap}>
              <XpProgressBar xp={localXp} />
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  closeBtn: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    width: TouchTarget.min - 8,
    height: TouchTarget.min - 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    color: Colors.textPrimary,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  tagPill: {
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
  },
  tagText: {
    color: Colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  metaGrid: {
    marginTop: Spacing.xs,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingVertical: Spacing.sm + 2,
    paddingHorizontal: Spacing.xs,
  },
  metaItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  metaDivider: {
    width: 1,
    height: 26,
    backgroundColor: Colors.borderSubtle,
  },
  metaLabel: {
    color: Colors.textMuted,
    fontSize: 9.5,
  },
  metaValue: {
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  xpWrap: {
    width: '100%',
    marginTop: 2,
  },
});
