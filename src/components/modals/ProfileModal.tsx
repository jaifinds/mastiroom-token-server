import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, AvatarBadge, RankChip, XpProgressBar } from '@/components/ui';
import { COSMETIC_CATALOG } from '@/constants';
import { DEFAULT_DOB, computeAgeFromDob, validateProfileInput } from '@/domain';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { GenderOption, PlayerProfile, ProfileUpdateInput } from '@/types';

const GENDER_OPTIONS: Array<{ id: GenderOption; label: string }> = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'non_binary', label: 'Non-binary' },
  { id: 'prefer_not_to_say', label: 'Prefer not to say' },
  { id: 'custom', label: 'Custom' },
];

interface ProfileModalProps {
  visible: boolean;
  player: PlayerProfile;
  ownedAvatarIds: string[];
  onClose: () => void;
  onSave: (patch: ProfileUpdateInput) => Promise<{ ok: boolean; errorMessage?: string }>;
  onPickImageHook: () => Promise<{ ok: boolean; uri?: string; message: string }>;
  onDeleteAccount: () => void;
  onSignOut: () => void;
}

export function ProfileModal({
  visible,
  player,
  ownedAvatarIds,
  onClose,
  onSave,
  onPickImageHook: _onPickImageHook,
  onDeleteAccount,
  onSignOut,
}: ProfileModalProps) {
  const [name, setName] = useState(player.displayName);
  const [avatarId, setAvatarId] = useState(player.avatarId);
  const [dob, setDob] = useState(player.dob ?? DEFAULT_DOB);
  const [gender, setGender] = useState<GenderOption | null>(player.gender);
  const [customGender, setCustomGender] = useState(player.customGender ?? '');
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      setName(player.displayName);
      setAvatarId(player.avatarId);
      setDob(player.dob ?? DEFAULT_DOB);
      setGender(player.gender);
      setCustomGender(player.customGender ?? '');
      setConfirmDeleteVisible(false);
      setFeedback(null);
    }
  }, [player, visible]);

  const avatarOptions = COSMETIC_CATALOG.filter(
    (c) => c.kind === 'avatar' && ownedAvatarIds.includes(c.id),
  );
  const computedAge = computeAgeFromDob(dob);

  const handleSave = async () => {
    const patch: ProfileUpdateInput = {
      displayName: name,
      avatarId,
      dob: dob.trim() || DEFAULT_DOB,
      gender,
      customGender: gender === 'custom' ? customGender : null,
    };

    const check = validateProfileInput(patch);
    if (!check.ok) {
      setFeedback({
        kind: 'error',
        message:
          check.errors.displayName ??
          check.errors.dob ??
          check.errors.customGender ??
          'Please fix highlighted fields.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await onSave(patch);
      setFeedback(
        res.ok
          ? { kind: 'success', message: 'Profile saved! Only your computed age is visible to others.' }
          : { kind: 'error', message: res.errorMessage ?? 'Could not save profile.' },
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenLegal = (path: 'privacy.html' | 'terms.html' | 'delete-account.html') => {
    void Linking.openURL(`https://hackathon-2026-dec.web.app/${path}`).catch(() => undefined);
  };

  const handleOpenAdPrivacy = async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const admob = require('react-native-google-mobile-ads') as {
        AdsConsent?: { showPrivacyOptionsForm?: () => Promise<unknown> };
      };
      if (admob?.AdsConsent?.showPrivacyOptionsForm) {
        await admob.AdsConsent.showPrivacyOptionsForm();
        setFeedback({ kind: 'success', message: 'Ad privacy preferences updated.' });
        return;
      }
    } catch {
      // Not required in this region or unavailable in offline dev mode
    }
    setFeedback({
      kind: 'info',
      message: 'Ad privacy form is not required for your region right now.',
    });
  };

  const handleAdjustDobYear = (delta: number) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim() || DEFAULT_DOB);
    const y = match ? Number(match[1]) : 2000;
    const m = match ? match[2] : '01';
    const d = match ? match[3] : '01';
    const maxYear = new Date().getFullYear() - 5;
    const nextY = Math.min(maxYear, Math.max(1940, y + delta));
    setDob(`${nextY}-${m}-${d}`);
  };

  const handleCopyTag = async () => {
    try {
      await Clipboard.setStringAsync(player.playerTag);
      setFeedback({ kind: 'success', message: `Copied player tag ${player.playerTag}.` });
    } catch {
      setFeedback({ kind: 'info', message: `Your player tag is ${player.playerTag}.` });
    }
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
          <View style={styles.header}>
            <Text style={[Typography.screenTitle, styles.title]}>Player Profile</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close profile modal"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <View style={styles.summaryCard}>
              <AvatarBadge
                avatarId={avatarId}
                dpUri={player.dpUri}
                badgeId={player.badgeId}
                size={60}
                level={player.level}
              />
              <View style={styles.summaryCopy}>
                <View style={styles.nameRow}>
                  <Text style={[Typography.sectionTitle, styles.summaryName]} numberOfLines={1}>
                    {player.displayName}
                  </Text>
                  <RankChip rank={player.rank} compact />
                </View>
                <View style={styles.tagAgeRow}>
                  <Pressable onPress={handleCopyTag} style={styles.tagPill}>
                    <Text style={[Typography.micro, styles.tagText]}>{player.playerTag}</Text>
                    <Ionicons name="copy-outline" size={12} color={Colors.primaryDark} />
                  </Pressable>
                  {computedAge !== null ? (
                    <Text style={[Typography.micro, styles.agePublic]}>Age {computedAge}</Text>
                  ) : null}
                </View>
                <XpProgressBar xp={player.xp} />
              </View>
            </View>

            {feedback ? (
              <View
                style={[
                  styles.feedback,
                  feedback.kind === 'success'
                    ? styles.fbSuccess
                    : feedback.kind === 'error'
                      ? styles.fbError
                      : styles.fbInfo,
                ]}
              >
                <Text
                  style={[
                    Typography.caption,
                    {
                      color:
                        feedback.kind === 'success'
                          ? Colors.successDark
                          : feedback.kind === 'error'
                            ? Colors.dangerDark
                            : Colors.primaryDark,
                      flex: 1,
                    },
                  ]}
                >
                  {feedback.message}
                </Text>
              </View>
            ) : null}

            <Text style={[Typography.micro, styles.authInfo]}>
              Signed in via {player.authProvider.toUpperCase()} • Email, exact DOB & tokens stay strictly private.
            </Text>

            <View style={styles.field}>
              <Text style={[Typography.caption, styles.label]}>Avatar (DP)</Text>
              <View style={styles.avatarRow}>
                {avatarOptions.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => setAvatarId(item.id)}
                    style={[
                      styles.avatarChoice,
                      { backgroundColor: item.accentColor },
                      avatarId === item.id && styles.avatarSelected,
                    ]}
                  >
                    <Text style={styles.avatarEmoji}>{item.symbol}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[Typography.caption, styles.label]}>Player Name (Public)</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor={Colors.textMuted}
                maxLength={16}
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <View style={styles.dpHeader}>
                <Text style={[Typography.caption, styles.label]}>Date of Birth (Private)</Text>
                {computedAge !== null ? (
                  <Text style={[Typography.micro, styles.publicHint]}>
                    Publicly shown as: Age {computedAge}
                  </Text>
                ) : null}
              </View>
              <TextInput
                value={dob}
                onChangeText={setDob}
                placeholder={DEFAULT_DOB}
                placeholderTextColor={Colors.textMuted}
                maxLength={10}
                keyboardType="numbers-and-punctuation"
                style={styles.input}
              />
              <View style={styles.dobSteppers}>
                {[-10, -1, 1, 10].map((delta) => (
                  <Pressable
                    key={delta}
                    onPress={() => handleAdjustDobYear(delta)}
                    accessibilityRole="button"
                    style={styles.dobChip}
                  >
                    <Text style={[Typography.micro, styles.dobChipText]}>
                      {delta > 0 ? `+${delta}y` : `${delta}y`}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[Typography.caption, styles.label]}>Gender (Public)</Text>
              <View style={styles.genderWrap}>
                {GENDER_OPTIONS.map((opt) => {
                  const active = gender === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setGender(opt.id)}
                      style={[styles.genderChip, active && styles.genderChipActive]}
                    >
                      <Text
                        style={[
                          Typography.caption,
                          { color: active ? Colors.textInverse : Colors.textSecondary },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {gender === 'custom' ? (
                <TextInput
                  value={customGender}
                  onChangeText={setCustomGender}
                  placeholder="Enter custom label"
                  placeholderTextColor={Colors.textMuted}
                  maxLength={20}
                  style={styles.input}
                />
              ) : null}
            </View>

            <AppButton
              label="Save Profile"
              variant="primary"
              fullWidth
              loading={isSaving}
              onPress={handleSave}
            />
            <AppButton
              label="Switch Account / Sign Out"
              variant="secondary"
              fullWidth
              compact
              onPress={() => {
                onClose();
                onSignOut();
              }}
            />

            {/* Legal & Privacy Links */}
            <View style={styles.legalLinksRow}>
              <Pressable onPress={() => handleOpenLegal('privacy.html')} style={styles.legalPill}>
                <Text style={styles.legalPillText}>Privacy</Text>
              </Pressable>
              <Pressable onPress={() => handleOpenLegal('terms.html')} style={styles.legalPill}>
                <Text style={styles.legalPillText}>Terms</Text>
              </Pressable>
              <Pressable onPress={() => handleOpenLegal('delete-account.html')} style={styles.legalPill}>
                <Text style={styles.legalPillText}>Web Deletion</Text>
              </Pressable>
              <Pressable onPress={() => { void handleOpenAdPrivacy(); }} style={styles.legalPill}>
                <Text style={styles.legalPillText}>Ad Privacy</Text>
              </Pressable>
            </View>

            {/* Play Store Required In-App Account Deletion */}
            <Pressable
              onPress={() => setConfirmDeleteVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Delete account"
              style={styles.deleteLink}
            >
              <Ionicons name="trash-outline" size={16} color={Colors.dangerDark} />
              <Text style={[Typography.caption, styles.deleteLinkText]}>Delete Account</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>

      {/* Account Deletion Confirmation Modal */}
      <Modal
        visible={confirmDeleteVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View style={styles.confirmBackdrop}>
          <View style={[styles.confirmCard, Shadows.hero]}>
            <Ionicons name="warning" size={32} color={Colors.danger} />
            <Text style={[Typography.screenTitle, styles.confirmTitle]}>
              Delete MastiRoom Account?
            </Text>
            <Text style={[Typography.body, styles.confirmSub]}>
              This permanently removes your profile, DOB, friends, and session data, and signs you out.
            </Text>
            <View style={styles.confirmRow}>
              <AppButton
                label="Cancel"
                variant="secondary"
                compact
                onPress={() => setConfirmDeleteVisible(false)}
                style={styles.flexBtn}
              />
              <AppButton
                label="Delete Forever"
                variant="danger"
                compact
                onPress={() => {
                  setConfirmDeleteVisible(false);
                  onClose();
                  onDeleteAccount();
                }}
                style={styles.flexBtn}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: Colors.backdrop, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    maxHeight: '92%',
    gap: Spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: Colors.textPrimary },
  closeBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { gap: Spacing.md, paddingBottom: Spacing.md },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  summaryCopy: { flex: 1, gap: 5 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  summaryName: { color: Colors.textPrimary, flexShrink: 1 },
  tagAgeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  tagText: { color: Colors.primaryDark, fontVariant: ['tabular-nums'] },
  agePublic: { color: Colors.textSecondary, fontVariant: ['tabular-nums'] },
  authInfo: { color: Colors.textMuted },
  feedback: { borderRadius: Radii.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  fbSuccess: { backgroundColor: Colors.successSoft },
  fbError: { backgroundColor: Colors.dangerSoft },
  fbInfo: { backgroundColor: Colors.primarySoft },
  field: { gap: 6 },
  dpHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  publicHint: { color: Colors.primaryDark, fontVariant: ['tabular-nums'] },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  uploadText: { color: Colors.primaryDark },
  dobSteppers: { flexDirection: 'row', gap: 6 },
  dobChip: {
    flex: 1,
    minHeight: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dobChipText: { color: Colors.primaryDark, fontVariant: ['tabular-nums'] },
  legalLinksRow: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  legalPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
  },
  legalPillText: { color: Colors.textSecondary, fontSize: 11, fontWeight: '700' },
  label: { color: Colors.textSecondary },
  avatarRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  avatarChoice: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.surface,
  },
  avatarSelected: { borderColor: Colors.primaryDark, borderWidth: 3 },
  avatarEmoji: { fontSize: 24 },
  input: {
    minHeight: TouchTarget.control - 4,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  genderWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  genderChip: {
    minHeight: 38,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primaryDark },
  deleteLink: {
    minHeight: TouchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deleteLinkText: { color: Colors.dangerDark, fontWeight: '700' },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  confirmCard: {
    width: '100%',
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  confirmTitle: { color: Colors.dangerDark, textAlign: 'center' },
  confirmSub: { color: Colors.textSecondary, textAlign: 'center' },
  confirmRow: { flexDirection: 'row', gap: Spacing.sm, width: '100%' },
  flexBtn: { flex: 1 },
});
