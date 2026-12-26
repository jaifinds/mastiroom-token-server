import React, { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORIES, GAME_TIMERS } from '@/constants';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';
import type { CategoryId } from '@/types';

import PEEKER_MASCOT from '../../../assets/images/mascot_spy_peeker.jpg';

type PickerOptionId = CategoryId | 'random';

interface CategoryVoteModalProps {
  visible: boolean;
  secondsLeft: number;
  counts: Record<CategoryId, number>;
  selectedCategory: CategoryId | null;
  onSelectCategory: (categoryId: CategoryId) => void;
}

const OPTION_LIST: ReadonlyArray<{ id: PickerOptionId; label: string; emoji: string }> = [
  ...CATEGORIES.map((c) => ({ id: c.id as PickerOptionId, label: c.label, emoji: c.emoji })),
  { id: 'random', label: 'Random', emoji: '🎲' },
];

/**
 * 2-column glossy Category Picker matching UI reference 4:
 * - Cute Spy mascot peeking over the top-left edge.
 * - Max 6-second countdown timer (starts immediately once all players lock in).
 * - 6 rounded category pills with live vote counts + glossy gold "Confirm" button.
 */
export function CategoryVoteModal({
  visible,
  secondsLeft,
  counts,
  selectedCategory,
  onSelectCategory,
}: CategoryVoteModalProps) {
  const [draftOption, setDraftOption] = useState<PickerOptionId>('random');

  useEffect(() => {
    if (visible && !selectedCategory) {
      setDraftOption('random');
    }
  }, [selectedCategory, visible]);

  const progress = Math.max(0, Math.min(1, secondsLeft / GAME_TIMERS.categoryVoteSeconds));
  const isLocked = selectedCategory !== null;

  const handleConfirm = () => {
    if (isLocked) return;
    if (draftOption === 'random') {
      const pick = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)].id;
      onSelectCategory(pick);
    } else {
      onSelectCategory(draftOption);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.cardAnchor}>
          {/* Peeking Spy mascot sticker perched on top-left corner */}
          <View style={[styles.peekerBadge, Shadows.floating]} pointerEvents="none">
            <Image source={PEEKER_MASCOT} style={styles.peekerImg} resizeMode="cover" />
          </View>

          <View style={[styles.card, Shadows.hero]}>
            {/* Title + max 6s countdown */}
            <View style={styles.header}>
              <Text style={styles.title}>Select a category</Text>
              <View style={styles.timerRow}>
                <Ionicons
                  name="timer-outline"
                  size={18}
                  color={secondsLeft <= 3 ? '#EF4444' : '#F97316'}
                />
                <Text style={[styles.timerText, secondsLeft <= 3 && { color: '#EF4444' }]}>
                  {secondsLeft}s
                </Text>
              </View>
            </View>

            {/* Thin progress track */}
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${Math.round(progress * 100)}%`,
                    backgroundColor: secondsLeft <= 3 ? '#EF4444' : '#3B82F6',
                  },
                ]}
              />
            </View>

            {/* 2-Column Pill Grid */}
            <View style={styles.grid}>
              {OPTION_LIST.map((opt) => {
                const voteCount = opt.id === 'random' ? 0 : (counts[opt.id] ?? 0);
                const isSelected = isLocked
                  ? selectedCategory === opt.id
                  : draftOption === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      if (!isLocked) setDraftOption(opt.id);
                    }}
                    disabled={isLocked}
                    accessibilityRole="button"
                    accessibilityLabel={`${opt.label}${voteCount > 0 ? `, ${voteCount} votes` : ''}`}
                    style={({ pressed }) => [
                      styles.pill,
                      isSelected && styles.pillSelected,
                      isLocked && !isSelected && styles.pillLocked,
                      { opacity: pressed && !isLocked ? 0.9 : 1 },
                    ]}
                  >
                    {/* Live voter indicator badge perched on top-right corner */}
                    {voteCount > 0 ? (
                      <View style={styles.voterDots}>
                        <Ionicons name="person" size={9} color="#FFFFFF" />
                        <Text style={styles.voterCount}>{voteCount}</Text>
                      </View>
                    ) : null}

                    <Text style={styles.emoji}>{opt.emoji}</Text>
                    <Text
                      style={[styles.pillLabel, isSelected && styles.pillLabelSelected]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                    {isSelected ? (
                      <Ionicons name="checkmark" size={16} color="#1D4ED8" />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            <Text style={[Typography.micro, styles.hintText]}>
              {isLocked
                ? 'Locked! Starts immediately once all players pick.'
                : 'Starts right away once everyone confirms.'}
            </Text>

            {/* Glossy bevelled orange/gold Confirm button */}
            <Pressable
              onPress={handleConfirm}
              disabled={isLocked}
              accessibilityRole="button"
              accessibilityLabel="Confirm category"
              style={({ pressed }) => [
                styles.confirmWrap,
                Shadows.button,
                { opacity: isLocked ? 0.65 : pressed ? 0.92 : 1 },
              ]}
            >
              <LinearGradient
                colors={isLocked ? ['#94A3B8', '#64748B'] : ['#FFD54F', '#FFA000', '#F57C00']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.confirmBtn}
              >
                <Text style={styles.confirmText}>
                  {isLocked ? 'Locked ✓' : 'Confirm'}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,22,64,0.68)',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  cardAnchor: {
    position: 'relative',
    paddingTop: 34,
  },
  peekerBadge: {
    position: 'absolute',
    top: -4,
    left: 20,
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    backgroundColor: '#103C96',
    zIndex: 10,
  },
  peekerImg: {
    width: '100%',
    height: '100%',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: Spacing.lg,
    paddingTop: 28,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm + 2,
    borderWidth: 2,
    borderColor: '#E0F2FE',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 64,
    gap: Spacing.sm,
  },
  title: {
    color: '#0F172A',
    fontSize: 19,
    fontWeight: '900',
    flex: 1,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  timerText: {
    color: '#F97316',
    fontSize: 18,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 6,
    borderRadius: Radii.pill,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginTop: 4,
  },
  pill: {
    width: '48%',
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 6,
    position: 'relative',
  },
  pillSelected: {
    borderWidth: 2,
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  pillLocked: {
    opacity: 0.55,
  },
  voterDots: {
    position: 'absolute',
    top: -7,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#2563EB',
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  voterCount: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  emoji: {
    fontSize: 18,
  },
  pillLabel: {
    flex: 1,
    color: '#1E293B',
    fontSize: 12.5,
    fontWeight: '800',
  },
  pillLabelSelected: {
    color: '#1D4ED8',
  },
  hintText: {
    color: Colors.textMuted,
    textAlign: 'center',
  },
  confirmWrap: {
    alignSelf: 'center',
    width: '72%',
    borderRadius: Radii.pill,
    marginTop: 2,
  },
  confirmBtn: {
    minHeight: 48,
    borderRadius: Radii.pill,
    borderWidth: 2,
    borderColor: '#FFF8E1',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 4,
    borderBottomColor: '#C2410C',
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    textShadowColor: 'rgba(124,45,18,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
