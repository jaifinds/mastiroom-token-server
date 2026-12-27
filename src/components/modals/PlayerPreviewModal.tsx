import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge, RankChip, XpProgressBar } from '@/components/ui';
import {
  resolveNameStyleColor,
  resolveProfileBannerGradient,
  resolveTitleTag,
} from '@/domain/cosmeticStyles';
import { blockUser, isUserBlocked, submitSafetyReport, unblockUser } from '@/services/firebase';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { RoomPlayer } from '@/types';

interface PlayerPreviewModalProps {
  visible: boolean;
  player: RoomPlayer | null;
  /** Current signed-in user UID (enables UGC Report & Block for other players) */
  viewerUid?: string;
  /** Optional context for moderation reports */
  reportContext?: 'game_room' | 'hangout_room' | 'profile';
  roomCode?: string | null;
  /** Passed ONLY when previewing the local player's own EXP bar */
  localXp?: number;
  /** Optional equipped showoff cosmetics for prestige preview card */
  bannerId?: string;
  frameId?: string;
  nameStyleId?: string;
  titleId?: string;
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
  viewerUid,
  reportContext = 'profile',
  roomCode = null,
  localXp,
  bannerId,
  frameId,
  nameStyleId,
  titleId,
  onClose,
}: PlayerPreviewModalProps) {
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [safetyFeedback, setSafetyFeedback] = useState<string | null>(null);
  const [blockedVersion, setBlockedVersion] = useState(0);

  if (!player) return null;

  const isOtherUser = Boolean(viewerUid && viewerUid !== player.id);
  const blocked = blockedVersion >= 0 && isUserBlocked(player.id);
  const bannerColors = resolveProfileBannerGradient(bannerId);
  const isDarkBanner = Boolean(bannerId && bannerId !== 'bn-default');
  const titleTag = resolveTitleTag(titleId);
  const nameColor = resolveNameStyleColor(nameStyleId);

  const handleToggleBlock = async () => {
    if (!viewerUid) return;
    if (blocked) {
      const res = await unblockUser(viewerUid, player.id);
      setSafetyFeedback(res.ok ? `${player.displayName} unblocked.` : (res.error ?? 'Could not unblock.'));
    } else {
      const res = await blockUser(viewerUid, player.id);
      setSafetyFeedback(
        res.ok
          ? `${player.displayName} blocked. Their messages will be hidden.`
          : (res.error ?? 'Could not block user.'),
      );
    }
    setBlockedVersion((v) => v + 1);
  };

  const handleSubmitReport = async () => {
    if (!viewerUid) return;
    const res = await submitSafetyReport({
      reporterId: viewerUid,
      targetId: player.id,
      targetName: player.displayName,
      context: reportContext,
      roomCode,
      reason: reportReason,
    });
    setSafetyFeedback(res.message);
    if (res.ok) {
      setReportReason('');
      setReportOpen(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.card, Shadows.hero]} onPress={(e) => e.stopPropagation()}>
          <LinearGradient
            colors={bannerColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.bannerHeader}
          >
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close player preview"
              style={[styles.closeBtn, isDarkBanner && styles.closeBtnDark]}
            >
              <Ionicons
                name="close"
                size={20}
                color={isDarkBanner ? '#FFFFFF' : Colors.textSecondary}
              />
            </Pressable>

            <AvatarBadge
              avatarId={player.avatarId}
              dpUri={player.dpUri}
              badgeId={player.badgeId}
              frameId={frameId}
              size={68}
              level={player.level}
            />

            <View style={styles.nameTitleRow}>
              <Text
                style={[
                  Typography.screenTitle,
                  styles.name,
                  isDarkBanner ? { color: nameColor } : undefined,
                ]}
                numberOfLines={1}
              >
                {player.displayName}
              </Text>
              {titleTag ? (
                <View style={[styles.titlePill, { backgroundColor: titleTag.bg }]}>
                  <Text style={[styles.titlePillTxt, { color: titleTag.fg }]}>
                    {titleTag.text}
                  </Text>
                </View>
              ) : null}
            </View>
          </LinearGradient>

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

          {safetyFeedback ? (
            <Text style={[Typography.micro, styles.safetyNote]}>{safetyFeedback}</Text>
          ) : null}

          {/* Play Store Required UGC Safety: Report & Block other players */}
          {isOtherUser ? (
            <View style={styles.safetyWrap}>
              <View style={styles.safetyRow}>
                <Pressable
                  onPress={() => {
                    setSafetyFeedback(null);
                    setReportOpen((v) => !v);
                  }}
                  accessibilityRole="button"
                  style={styles.safetyBtn}
                >
                  <Ionicons name="flag-outline" size={14} color={Colors.dangerDark} />
                  <Text style={styles.safetyBtnText}>Report</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void handleToggleBlock();
                  }}
                  accessibilityRole="button"
                  style={styles.safetyBtn}
                >
                  <Ionicons
                    name={blocked ? 'checkmark-circle-outline' : 'ban-outline'}
                    size={14}
                    color={Colors.dangerDark}
                  />
                  <Text style={styles.safetyBtnText}>{blocked ? 'Unblock' : 'Block'}</Text>
                </Pressable>
              </View>

              {reportOpen ? (
                <View style={styles.reportBox}>
                  <TextInput
                    value={reportReason}
                    onChangeText={(t) => setReportReason(t.slice(0, 200))}
                    placeholder="Reason (e.g. abusive voice/chat)"
                    placeholderTextColor={Colors.textMuted}
                    maxLength={200}
                    style={styles.reportInput}
                  />
                  <Pressable
                    onPress={() => {
                      void handleSubmitReport();
                    }}
                    accessibilityRole="button"
                    style={styles.reportSubmit}
                  >
                    <Text style={styles.reportSubmitText}>Send Report</Text>
                  </Pressable>
                </View>
              ) : null}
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
    paddingBottom: Spacing.xl,
    overflow: 'hidden',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  bannerHeader: {
    width: '100%',
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.md,
    paddingHorizontal: Spacing.xl,
    alignItems: 'center',
    gap: 6,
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
  closeBtnDark: {
    backgroundColor: 'rgba(15,23,42,0.45)',
  },
  nameTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  titlePill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  titlePillTxt: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  name: {
    color: Colors.textPrimary,
    marginTop: 2,
    flexShrink: 1,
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
  safetyNote: {
    color: Colors.primaryDark,
    textAlign: 'center',
  },
  safetyWrap: {
    width: '100%',
    gap: Spacing.xs,
    marginTop: 4,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  safetyRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  safetyBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: Colors.dangerSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  safetyBtnText: {
    color: Colors.dangerDark,
    fontSize: 12,
    fontWeight: '800',
  },
  reportBox: {
    gap: Spacing.xs,
  },
  reportInput: {
    minHeight: 38,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm,
    color: Colors.textPrimary,
    fontSize: 12.5,
  },
  reportSubmit: {
    minHeight: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportSubmitText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
