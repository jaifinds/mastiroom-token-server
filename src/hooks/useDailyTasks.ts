import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MILESTONE_CHESTS,
  TASK_DEFINITIONS,
  getTaskCurrentProgress,
} from '@/domain';
import { services } from '@/services/ServiceContainer';
import { loadDailyTasksState, saveDailyTasksState } from '@/services/storage/sessionStorage';
import type {
  CategoryId,
  CustomWordSubmission,
  TaskMilestoneChest,
  TaskProgressCounters,
} from '@/types';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Tracks real SpyVoice daily & growth tasks, activeness (0..100), milestone chests,
 * and custom word-pair submissions. Every coin/XP reward is routed through
 * CoinEconomyService / AuthenticationService with idempotency keys.
 */
export function useDailyTasks(level: number) {
  const [roundsPlayed, setRoundsPlayed] = useState(0);
  const [wins, setWins] = useState(0);
  const [friendsAction, setFriendsAction] = useState(0);
  const [submissions, setSubmissions] = useState<CustomWordSubmission[]>([]);
  const [claimedTaskIds, setClaimedTaskIds] = useState<string[]>([]);
  const [claimedMilestones, setClaimedMilestones] = useState<number[]>([]);
  const [activeness, setActiveness] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const claimingRef = useRef(false);
  const hydratedRef = useRef(false);

  // Hydrate persisted daily task progress on mount so restarts don't reset tasks to 0
  useEffect(() => {
    let active = true;
    void loadDailyTasksState(todayKey()).then((saved) => {
      if (!active) return;
      if (saved) {
        setRoundsPlayed(saved.roundsPlayed);
        setWins(saved.wins);
        setFriendsAction(saved.friendsAction);
        setActiveness(saved.activeness);
        setClaimedTaskIds(saved.claimedTaskIds);
        setClaimedMilestones(saved.claimedMilestones);
      }
      hydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    void saveDailyTasksState({
      dateKey: todayKey(),
      roundsPlayed,
      wins,
      friendsAction,
      activeness,
      claimedTaskIds,
      claimedMilestones,
    });
  }, [activeness, claimedMilestones, claimedTaskIds, friendsAction, roundsPlayed, wins]);

  const counters: TaskProgressCounters = useMemo(
    () => ({
      roundsPlayed,
      wins,
      wordsSubmitted: submissions.length,
      friendsAction,
      level,
    }),
    [friendsAction, level, roundsPlayed, submissions.length, wins],
  );

  const clearFeedback = useCallback(() => setFeedback(null), []);

  const recordRoundCompleted = useCallback((won: boolean) => {
    setRoundsPlayed((prev) => prev + 1);
    if (won) {
      setWins((prev) => prev + 1);
    }
  }, []);

  const recordFriendAction = useCallback(() => {
    setFriendsAction((prev) => prev + 1);
  }, []);

  const submitWordPair = useCallback(
    async (
      categoryId: CategoryId | null,
      rawVillagerWord: string,
      rawSpyWord: string,
      submittedBy = 'player-local-1',
    ) => {
      const res = await services.submissions.submitWordPair(
        categoryId,
        rawVillagerWord,
        rawSpyWord,
        submittedBy,
      );
      if (!res.ok || !res.submission) {
        return { ok: false, errorMessage: res.errorMessage ?? 'Invalid word pair.' };
      }
      setSubmissions((prev) => [res.submission!, ...prev]);
      return { ok: true, submission: res.submission };
    },
    [],
  );

  const claimTask = useCallback(
    async (taskId: string) => {
      if (claimingRef.current) return false;
      const task = TASK_DEFINITIONS.find((t) => t.id === taskId);
      if (!task) return false;
      if (claimedTaskIds.includes(task.id)) return false;

      const current = getTaskCurrentProgress(task, counters);
      if (current < task.target) {
        setFeedback({ kind: 'error', message: `Complete "${task.title}" to claim this reward.` });
        return false;
      }

      claimingRef.current = true;
      try {
        const key = `task:${task.id}:${todayKey()}`;
        if (task.rewardCoins > 0) {
          const coinRes = await services.economy.creditMatchReward(
            key,
            task.rewardCoins,
            `Task reward: ${task.title}`,
          );
          if (!coinRes.ok && coinRes.errorCode !== 'DUPLICATE_REQUEST') {
            setFeedback({ kind: 'error', message: coinRes.errorMessage ?? 'Claim failed.' });
            return false;
          }
          if (coinRes.errorCode === 'DUPLICATE_REQUEST') {
            setClaimedTaskIds((prev) => (prev.includes(task.id) ? prev : [...prev, task.id]));
            return false;
          }
        }

        if (task.rewardXp > 0) {
          await services.auth.awardXp(key, task.rewardXp, `Task EXP: ${task.title}`);
        }

        setClaimedTaskIds((prev) => (prev.includes(task.id) ? prev : [...prev, task.id]));
        if (task.rewardActiveness > 0) {
          setActiveness((prev) => Math.min(100, prev + task.rewardActiveness));
        }

        const parts: string[] = [];
        if (task.rewardCoins > 0) parts.push(`+${task.rewardCoins} coins`);
        if (task.rewardActiveness > 0) parts.push(`+${task.rewardActiveness} activeness`);
        if (task.rewardXp > 0) parts.push(`+${task.rewardXp} EXP`);
        setFeedback({ kind: 'success', message: `Claimed ${parts.join(', ')}!` });
        return true;
      } finally {
        claimingRef.current = false;
      }
    },
    [claimedTaskIds, counters],
  );

  const claimMilestone = useCallback(
    async (chest: TaskMilestoneChest) => {
      if (claimingRef.current) return false;
      if (claimedMilestones.includes(chest.threshold)) return false;
      if (activeness < chest.threshold) {
        setFeedback({
          kind: 'error',
          message: `Reach ${chest.threshold} activeness to unlock this chest.`,
        });
        return false;
      }

      claimingRef.current = true;
      try {
        const key = `chest:${chest.threshold}:${todayKey()}`;
        const coinRes = await services.economy.creditMatchReward(
          key,
          chest.rewardCoins,
          `Activeness chest (${chest.threshold})`,
        );
        if (!coinRes.ok && coinRes.errorCode !== 'DUPLICATE_REQUEST') {
          setFeedback({ kind: 'error', message: coinRes.errorMessage ?? 'Could not open chest.' });
          return false;
        }
        await services.auth.awardXp(key, chest.rewardXp, `Chest ${chest.threshold} EXP`);
        setClaimedMilestones((prev) =>
          prev.includes(chest.threshold) ? prev : [...prev, chest.threshold],
        );
        setFeedback({
          kind: 'success',
          message: `Chest ${chest.threshold} opened! +${chest.rewardCoins} coins & +${chest.rewardXp} EXP.`,
        });
        return true;
      } finally {
        claimingRef.current = false;
      }
    },
    [activeness, claimedMilestones],
  );

  const claimAll = useCallback(async () => {
    let count = 0;
    for (const task of TASK_DEFINITIONS) {
      if (
        !claimedTaskIds.includes(task.id) &&
        getTaskCurrentProgress(task, counters) >= task.target
      ) {
        const ok = await claimTask(task.id);
        if (ok) count += 1;
      }
    }
    if (count === 0) {
      setFeedback({ kind: 'error', message: 'No completed tasks ready to claim right now.' });
    } else {
      setFeedback({ kind: 'success', message: `Claimed ${count} reward${count === 1 ? '' : 's'}!` });
    }
  }, [claimTask, claimedTaskIds, counters]);

  const claimableTaskCount = useMemo(
    () =>
      TASK_DEFINITIONS.filter(
        (t) => !claimedTaskIds.includes(t.id) && getTaskCurrentProgress(t, counters) >= t.target,
      ).length,
    [claimedTaskIds, counters],
  );

  const claimableChestCount = useMemo(
    () =>
      MILESTONE_CHESTS.filter(
        (c) => activeness >= c.threshold && !claimedMilestones.includes(c.threshold),
      ).length,
    [activeness, claimedMilestones],
  );

  return {
    tasks: TASK_DEFINITIONS,
    milestones: MILESTONE_CHESTS,
    counters,
    activeness,
    claimedTaskIds,
    claimedMilestones,
    submissions,
    feedback,
    hasClaimableRewards: claimableTaskCount + claimableChestCount > 0,
    claimableCount: claimableTaskCount + claimableChestCount,
    clearFeedback,
    recordRoundCompleted,
    recordFriendAction,
    submitWordPair,
    claimTask,
    claimMilestone,
    claimAll,
  };
}
