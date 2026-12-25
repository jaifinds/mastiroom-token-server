import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getTaskCurrentProgress } from '@/domain';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type {
  TaskDefinition,
  TaskMilestoneChest,
  TaskProgressCounters,
  TaskTab,
} from '@/types';

interface DailyTasksModalProps {
  visible: boolean;
  tasks: readonly TaskDefinition[];
  milestones: readonly TaskMilestoneChest[];
  counters: TaskProgressCounters;
  activeness: number;
  claimedTaskIds: string[];
  claimedMilestones: number[];
  feedback: { kind: 'success' | 'error'; message: string } | null;
  onClearFeedback: () => void;
  onClose: () => void;
  onClaimTask: (taskId: string) => void;
  onClaimMilestone: (chest: TaskMilestoneChest) => void;
  onClaimAll: () => void;
}

export function DailyTasksModal({
  visible,
  tasks,
  milestones,
  counters,
  activeness,
  claimedTaskIds,
  claimedMilestones,
  feedback,
  onClearFeedback,
  onClose,
  onClaimTask,
  onClaimMilestone,
  onClaimAll,
}: DailyTasksModalProps) {
  const [tab, setTab] = useState<TaskTab>('daily');
  const visibleTasks = tasks.filter((t) => t.tab === tab);
  const progressPct = Math.max(0, Math.min(100, activeness));

  const hasClaimable = visibleTasks.some(
    (t) => !claimedTaskIds.includes(t.id) && getTaskCurrentProgress(t, counters) >= t.target,
  );

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent>
      <View style={styles.root}>
        {/* Crisp vibrant green gradient header */}
        <LinearGradient
          colors={['#25D366', '#17B978', '#0F9B64']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.headerGrad}
        >
          <SafeAreaView edges={['top']} style={styles.headerSafe}>
            <View style={styles.topRow}>
              <Pressable
                onPress={() => {
                  onClearFeedback();
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel="Back from Daily Tasks"
                style={styles.backBtn}
              >
                <Ionicons name="chevron-back" size={24} color={Colors.textInverse} />
              </Pressable>

              {/* Segmented Tabs: Daily | Growth */}
              <View style={styles.tabs}>
                <Pressable
                  onPress={() => setTab('daily')}
                  style={[styles.tabPill, tab === 'daily' && styles.tabPillActive]}
                >
                  <Text style={[Typography.caption, tab === 'daily' ? styles.tabActiveText : styles.tabText]}>
                    Daily
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setTab('growth')}
                  style={[styles.tabPill, tab === 'growth' && styles.tabPillActive]}
                >
                  <Text style={[Typography.caption, tab === 'growth' ? styles.tabActiveText : styles.tabText]}>
                    Growth
                  </Text>
                </Pressable>
              </View>

              <View style={styles.backSpacer} />
            </View>

            {/* Activeness Counter */}
            <View style={styles.activenessRow}>
              <View>
                <Text style={[Typography.micro, styles.activeLabel]}>TODAY&apos;S ACTIVENESS</Text>
                <Text style={[Typography.heroTitle, styles.activeVal]}>{activeness} / 100</Text>
              </View>
              <View style={styles.resetBadge}>
                <Ionicons name="refresh" size={12} color="#E9FFF4" />
                <Text style={[Typography.micro, styles.resetText]}>Resets daily 00:00 UTC</Text>
              </View>
            </View>

            {/* 4 Milestone Reward Chests at 10, 40, 70, 100 */}
            <View style={[styles.chestCard, Shadows.card]}>
              <View style={styles.chestTrackWrap}>
                <View style={styles.chestTrackBg}>
                  <View style={[styles.chestTrackFill, { width: `${progressPct}%` }]} />
                </View>
                <View style={styles.chestRow}>
                  {milestones.map((chest) => {
                    const claimed = claimedMilestones.includes(chest.threshold);
                    const ready = !claimed && activeness >= chest.threshold;
                    return (
                      <Pressable
                        key={chest.threshold}
                        onPress={() => onClaimMilestone(chest)}
                        accessibilityRole="button"
                        accessibilityLabel={`Milestone chest ${chest.threshold}, ${claimed ? 'claimed' : ready ? 'ready' : 'locked'}`}
                        style={styles.chestNode}
                      >
                        <View
                          style={[
                            styles.chestIcon,
                            claimed && styles.chestClaimed,
                            ready && styles.chestReady,
                          ]}
                        >
                          <Ionicons
                            name={claimed ? 'checkmark' : 'gift'}
                            size={18}
                            color={
                              claimed
                                ? Colors.successDark
                                : ready
                                  ? '#623C00'
                                  : Colors.textMuted
                            }
                          />
                        </View>
                        <Text style={[Typography.micro, styles.chestThresh]}>{chest.label}</Text>
                        <Text style={[styles.chestReward, ready && { color: Colors.goldDark }]}>
                          +{chest.rewardCoins}c
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Feedback Toast */}
        {feedback ? (
          <View
            style={[
              styles.feedbackBanner,
              feedback.kind === 'success' ? styles.fbSuccess : styles.fbError,
            ]}
          >
            <Ionicons
              name={feedback.kind === 'success' ? 'checkmark-circle' : 'alert-circle'}
              size={16}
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

        {/* Task List */}
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {visibleTasks.map((task) => {
            const current = Math.min(task.target, getTaskCurrentProgress(task, counters));
            const isClaimed = claimedTaskIds.includes(task.id);
            const isReady = !isClaimed && current >= task.target;

            return (
              <View key={task.id} style={[styles.taskCard, Shadows.card]}>
                <View style={styles.taskInfo}>
                  <Text style={[Typography.cardTitle, styles.taskTitle]}>{task.title}</Text>
                  <Text style={[Typography.micro, styles.taskSub]}>
                    {task.subtitle} ({current}/{task.target})
                  </Text>
                  <View style={styles.rewardTags}>
                    {task.rewardCoins > 0 ? (
                      <View style={styles.tagCoin}>
                        <Text style={[Typography.micro, styles.tagCoinText]}>
                          🪙 +{task.rewardCoins}
                        </Text>
                      </View>
                    ) : null}
                    {task.rewardActiveness > 0 ? (
                      <View style={styles.tagActive}>
                        <Text style={[Typography.micro, styles.tagActiveText]}>
                          ⚡ +{task.rewardActiveness}
                        </Text>
                      </View>
                    ) : null}
                    {task.rewardXp > 0 ? (
                      <View style={styles.tagXp}>
                        <Text style={[Typography.micro, styles.tagXpText]}>
                          +{task.rewardXp} EXP
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <Pressable
                  onPress={() => onClaimTask(task.id)}
                  disabled={!isReady}
                  accessibilityRole="button"
                  accessibilityLabel={`${task.title} ${isClaimed ? 'claimed' : isReady ? 'claim reward' : 'locked'}`}
                  style={[
                    styles.claimPill,
                    isClaimed && styles.claimPillClaimed,
                    !isReady && !isClaimed && styles.claimPillLocked,
                  ]}
                >
                  <Text
                    style={[
                      Typography.caption,
                      {
                        color: isClaimed
                          ? Colors.textMuted
                          : isReady
                            ? '#FFFFFF'
                            : Colors.textSecondary,
                      },
                    ]}
                  >
                    {isClaimed ? 'Claimed' : isReady ? 'Claim' : `${current}/${task.target}`}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>

        {/* Sticky Full-Width Amber Claim All Button */}
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <Pressable
            onPress={onClaimAll}
            disabled={!hasClaimable}
            accessibilityRole="button"
            accessibilityLabel="Claim all completed task rewards"
            style={({ pressed }) => [
              styles.claimAllBtn,
              !hasClaimable && styles.claimAllDisabled,
              { opacity: pressed && hasClaimable ? 0.9 : 1 },
            ]}
          >
            <Text style={[Typography.sectionTitle, styles.claimAllText]}>Claim All</Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.homeBackground,
  },
  headerGrad: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    borderBottomLeftRadius: Radii.xl,
    borderBottomRightRadius: Radii.xl,
  },
  headerSafe: {
    gap: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.xs,
  },
  backBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSpacer: {
    width: TouchTarget.min,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.16)',
    borderRadius: Radii.pill,
    padding: 3,
    gap: 2,
  },
  tabPill: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  tabPillActive: {
    backgroundColor: Colors.surface,
  },
  tabText: {
    color: 'rgba(255,255,255,0.9)',
  },
  tabActiveText: {
    color: Colors.successDark,
  },
  activenessRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  activeLabel: {
    color: 'rgba(255,255,255,0.85)',
  },
  activeVal: {
    color: Colors.textInverse,
    fontVariant: ['tabular-nums'],
  },
  resetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.16)',
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  resetText: {
    color: '#E9FFF4',
    fontSize: 10,
  },
  chestCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  chestTrackWrap: {
    position: 'relative',
  },
  chestTrackBg: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: 19,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.surfaceTint,
    overflow: 'hidden',
  },
  chestTrackFill: {
    height: '100%',
    backgroundColor: Colors.gold,
    borderRadius: 3,
  },
  chestRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chestNode: {
    alignItems: 'center',
    gap: 2,
    minWidth: 52,
  },
  chestIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chestReady: {
    backgroundColor: Colors.goldLight,
    borderColor: Colors.goldDark,
  },
  chestClaimed: {
    backgroundColor: Colors.successSoft,
    borderColor: Colors.success,
  },
  chestThresh: {
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  chestReward: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  fbSuccess: { backgroundColor: Colors.successSoft },
  fbError: { backgroundColor: Colors.dangerSoft },
  list: {
    padding: Spacing.md,
    gap: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  taskInfo: {
    flex: 1,
    gap: 3,
  },
  taskTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
  },
  taskSub: {
    color: Colors.textMuted,
    fontWeight: '500',
  },
  rewardTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  tagCoin: {
    backgroundColor: Colors.goldSoft,
    borderRadius: Radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tagCoinText: { color: '#7A4900', fontSize: 10 },
  tagActive: {
    backgroundColor: Colors.successSoft,
    borderRadius: Radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tagActiveText: { color: Colors.successDark, fontSize: 10 },
  tagXp: {
    backgroundColor: Colors.primarySoft,
    borderRadius: Radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tagXpText: { color: Colors.primaryDark, fontSize: 10 },
  claimPill: {
    minWidth: 78,
    minHeight: 38,
    borderRadius: Radii.pill,
    backgroundColor: '#F59E0B',
    borderBottomWidth: 3,
    borderBottomColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  claimPillClaimed: {
    backgroundColor: Colors.surfaceMuted,
    borderBottomColor: Colors.border,
  },
  claimPillLocked: {
    backgroundColor: Colors.surfaceTint,
    borderBottomColor: Colors.border,
  },
  footer: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  claimAllBtn: {
    minHeight: TouchTarget.cta,
    borderRadius: Radii.pill,
    backgroundColor: '#F59E0B',
    borderBottomWidth: 4,
    borderBottomColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimAllDisabled: {
    opacity: 0.45,
  },
  claimAllText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
