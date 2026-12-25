import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORIES, CATEGORY_BY_ID } from '@/constants';
import { INPUT_LIMITS } from '@/security';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { CategoryId, CustomWordSubmission } from '@/types';

interface SubmitWordsModalProps {
  visible: boolean;
  submissions: CustomWordSubmission[];
  onClose: () => void;
  onSubmit: (
    categoryId: CategoryId | null,
    villagerWord: string,
    spyWord: string,
  ) => Promise<{ ok: boolean; errorMessage?: string }>;
}

export function SubmitWordsModal({
  visible,
  submissions,
  onClose,
  onSubmit,
}: SubmitWordsModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [villagerWord, setVillagerWord] = useState('');
  const [spyWord, setSpyWord] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );

  const activeCategory = selectedCategory ? CATEGORY_BY_ID[selectedCategory] : null;

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await onSubmit(selectedCategory, villagerWord, spyWord);
      if (!res.ok) {
        setFeedback({ kind: 'error', message: res.errorMessage ?? 'Please check your word pair.' });
        return;
      }
      setVillagerWord('');
      setSpyWord('');
      setFeedback({
        kind: 'success',
        message: 'Submitted to pending review! Admin approves entries before they go live.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              setFeedback(null);
              onClose();
            }}
            accessibilityRole="button"
            accessibilityLabel="Back from Submit Words"
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
          </Pressable>
          <Text style={[Typography.sectionTitle, styles.headerTitle]} numberOfLines={1}>
            Submit Words for Who&apos;s The Spy
          </Text>
          <View style={styles.spacer} />
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.rewardBanner}>
              <View style={styles.rewardIcon}>
                <Ionicons name="sparkles" size={20} color="#5B3800" />
              </View>
              <Text style={[Typography.bodyBold, styles.rewardText]}>
                5 coins per approved word pair, up to 25 per day. Entries are reviewed by admin before going live.
              </Text>
            </View>

            {feedback ? (
              <View
                style={[
                  styles.feedback,
                  feedback.kind === 'success' ? styles.fbSuccess : styles.fbError,
                ]}
              >
                <Ionicons
                  name={feedback.kind === 'success' ? 'checkmark-circle' : 'alert-circle'}
                  size={18}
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

            <View style={[styles.formCard, Shadows.card]}>
              <Pressable
                onPress={() => setShowPicker((prev) => !prev)}
                accessibilityRole="button"
                style={styles.themeRow}
              >
                <Text style={[Typography.bodyBold, styles.fieldLabel]}>Theme</Text>
                <View style={styles.themeValue}>
                  <Text
                    style={[
                      Typography.body,
                      { color: activeCategory ? Colors.primaryDark : Colors.textMuted },
                    ]}
                  >
                    {activeCategory ? `${activeCategory.emoji} ${activeCategory.label}` : 'Select a tag'}
                  </Text>
                  <Ionicons
                    name={showPicker ? 'chevron-down' : 'chevron-forward'}
                    size={18}
                    color={Colors.textMuted}
                  />
                </View>
              </Pressable>

              {showPicker ? (
                <View style={styles.tagGrid}>
                  {CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => {
                          setSelectedCategory(cat.id);
                          setShowPicker(false);
                          setFeedback(null);
                        }}
                        style={[styles.tagChip, active && styles.tagChipActive]}
                      >
                        <Text
                          style={[
                            Typography.caption,
                            { color: active ? Colors.textInverse : Colors.textPrimary },
                          ]}
                        >
                          {cat.emoji} {cat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.divider} />

              <View style={styles.inputGroup}>
                <View style={styles.inputLabelRow}>
                  <Text style={[Typography.bodyBold, styles.fieldLabel]}>Villager Word</Text>
                  <Text style={[Typography.micro, styles.counter]}>
                    {villagerWord.length}/{INPUT_LIMITS.wordMax}
                  </Text>
                </View>
                <TextInput
                  value={villagerWord}
                  onChangeText={(t) => {
                    setVillagerWord(t.slice(0, INPUT_LIMITS.wordMax));
                    setFeedback(null);
                  }}
                  placeholder="E.g. Burj Khalifa"
                  placeholderTextColor={Colors.textMuted}
                  maxLength={INPUT_LIMITS.wordMax}
                  style={styles.input}
                />
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.inputLabelRow}>
                  <Text style={[Typography.bodyBold, styles.fieldLabel]}>Spy Word</Text>
                  <Text style={[Typography.micro, styles.counter]}>
                    {spyWord.length}/{INPUT_LIMITS.wordMax}
                  </Text>
                </View>
                <TextInput
                  value={spyWord}
                  onChangeText={(t) => {
                    setSpyWord(t.slice(0, INPUT_LIMITS.wordMax));
                    setFeedback(null);
                  }}
                  placeholder="E.g. Eiffel Tower"
                  placeholderTextColor={Colors.textMuted}
                  maxLength={INPUT_LIMITS.wordMax}
                  style={styles.input}
                />
              </View>
            </View>

            {submissions.length > 0 ? (
              <View style={styles.queueWrap}>
                <Text style={[Typography.micro, styles.queueHeading]}>
                  YOUR SUBMISSIONS ({submissions.length})
                </Text>
                {submissions.slice(0, 5).map((sub) => (
                  <View key={sub.id} style={styles.queueRow}>
                    <Text style={[Typography.bodyBold, styles.queuePair]} numberOfLines={1}>
                      {sub.villagerWord} / {sub.spyWord}
                    </Text>
                    <View
                      style={[
                        styles.statusPill,
                        sub.status === 'approved'
                          ? styles.approvedPill
                          : sub.status === 'rejected'
                            ? styles.rejectedPill
                            : styles.pendingPill,
                      ]}
                    >
                      <Text
                        style={[
                          Typography.micro,
                          {
                            fontSize: 9,
                            color:
                              sub.status === 'approved'
                                ? Colors.successDark
                                : sub.status === 'rejected'
                                  ? Colors.dangerDark
                                  : Colors.goldDark,
                          },
                        ]}
                      >
                        {sub.status.replace('_', ' ').toUpperCase()}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => {
                void handleSubmit();
              }}
              disabled={isSubmitting}
              accessibilityRole="button"
              accessibilityLabel="Submit word pair"
              style={({ pressed }) => [
                styles.submitBtn,
                { opacity: isSubmitting ? 0.6 : pressed ? 0.9 : 1 },
              ]}
            >
              <Text style={[Typography.sectionTitle, styles.submitText]}>
                {isSubmitting ? 'SUBMITTING...' : 'SUBMIT'}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.homeBackground },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  backBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { flex: 1, color: Colors.textPrimary, textAlign: 'center', fontSize: 15 },
  spacer: { width: TouchTarget.min },
  body: { padding: Spacing.lg, gap: Spacing.md },
  rewardBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.goldSoft,
    borderWidth: 1.5,
    borderColor: Colors.gold,
    borderRadius: Radii.lg,
    padding: Spacing.md,
  },
  rewardIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardText: { flex: 1, color: '#5B3800', fontSize: 13, lineHeight: 19 },
  feedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  fbSuccess: { backgroundColor: Colors.successSoft },
  fbError: { backgroundColor: Colors.dangerSoft },
  formCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  themeRow: {
    minHeight: TouchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeValue: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tagGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  tagChip: {
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
  },
  tagChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primaryDark },
  divider: { height: 1, backgroundColor: Colors.borderSubtle },
  inputGroup: { gap: 6 },
  inputLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldLabel: { color: Colors.textPrimary },
  counter: { color: Colors.textMuted, fontVariant: ['tabular-nums'] },
  input: {
    minHeight: TouchTarget.control,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  queueWrap: { gap: Spacing.xs },
  queueHeading: { color: Colors.textMuted, letterSpacing: 0.6 },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  queuePair: { flex: 1, color: Colors.textPrimary, fontSize: 13 },
  statusPill: { borderRadius: Radii.pill, paddingHorizontal: Spacing.sm, paddingVertical: 2 },
  pendingPill: { backgroundColor: Colors.goldSoft },
  approvedPill: { backgroundColor: Colors.successSoft },
  rejectedPill: { backgroundColor: Colors.dangerSoft },
  footer: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  submitBtn: {
    minHeight: TouchTarget.cta,
    borderRadius: Radii.pill,
    backgroundColor: '#0EA5E9',
    borderBottomWidth: 4,
    borderBottomColor: '#0369A1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: Colors.textInverse, letterSpacing: 1 },
});
