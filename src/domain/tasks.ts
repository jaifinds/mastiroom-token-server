import { sanitizeSubmittedWord } from '@/security';
import type {
  CategoryId,
  TaskDefinition,
  TaskMilestoneChest,
  TaskProgressCounters,
} from '@/types';

export const MILESTONE_CHESTS: readonly TaskMilestoneChest[] = [
  { threshold: 10, rewardCoins: 5, rewardXp: 10, label: '10' },
  { threshold: 40, rewardCoins: 10, rewardXp: 15, label: '40' },
  { threshold: 70, rewardCoins: 15, rewardXp: 25, label: '70' },
  { threshold: 100, rewardCoins: 30, rewardXp: 50, label: '100' },
] as const;

export const TASK_DEFINITIONS: readonly TaskDefinition[] = [
  {
    id: 'daily-login',
    tab: 'daily',
    title: 'Daily Login',
    subtitle: 'Check in to MastiRoom today',
    target: 1,
    rewardCoins: 0,
    rewardActiveness: 5,
    rewardXp: 10,
    metric: 'login',
  },
  {
    id: 'daily-play-1',
    tab: 'daily',
    title: "Play 1 round of Who's the Spy",
    subtitle: 'Complete any Classic or Ranked round',
    target: 1,
    rewardCoins: 5,
    rewardActiveness: 10,
    rewardXp: 10,
    metric: 'roundsPlayed',
  },
  {
    id: 'daily-win-1',
    tab: 'daily',
    title: 'Win a match as Spy or Civilian',
    subtitle: 'Spot the bluff or escape detection',
    target: 1,
    rewardCoins: 8,
    rewardActiveness: 10,
    rewardXp: 15,
    metric: 'wins',
  },
  {
    id: 'daily-submit-word',
    tab: 'daily',
    title: 'Submit 1 custom word pair',
    subtitle: 'Contribute a word pair for admin review',
    target: 1,
    rewardCoins: 5,
    rewardActiveness: 10,
    rewardXp: 10,
    metric: 'wordsSubmitted',
  },
  {
    id: 'daily-friend',
    tab: 'daily',
    title: 'Add or Invite a Friend',
    subtitle: 'Grow your voice-room squad',
    target: 1,
    rewardCoins: 5,
    rewardActiveness: 5,
    rewardXp: 5,
    metric: 'friendsAction',
  },
  {
    id: 'growth-level-2',
    tab: 'growth',
    title: 'Reach Level 2',
    subtitle: 'Earn EXP by playing matches & daily tasks',
    target: 2,
    rewardCoins: 20,
    rewardActiveness: 0,
    rewardXp: 0,
    metric: 'level',
  },
  {
    id: 'growth-rounds-3',
    tab: 'growth',
    title: 'Complete 3 rounds',
    subtitle: 'Build your social deduction streak',
    target: 3,
    rewardCoins: 25,
    rewardActiveness: 0,
    rewardXp: 30,
    metric: 'roundsPlayed',
  },
  {
    id: 'growth-submit-3',
    tab: 'growth',
    title: 'Submit 3 word pairs',
    subtitle: 'Help expand the MastiRoom word bank',
    target: 3,
    rewardCoins: 20,
    rewardActiveness: 0,
    rewardXp: 25,
    metric: 'wordsSubmitted',
  },
] as const;

export function getTaskCurrentProgress(
  task: TaskDefinition,
  counters: TaskProgressCounters,
): number {
  switch (task.metric) {
    case 'login':
      return 1;
    case 'roundsPlayed':
      return counters.roundsPlayed;
    case 'wins':
      return counters.wins;
    case 'wordsSubmitted':
      return counters.wordsSubmitted;
    case 'friendsAction':
      return counters.friendsAction;
    case 'level':
      return counters.level;
  }
}

export interface WordPairValidationResult {
  ok: boolean;
  villagerWord: string;
  spyWord: string;
  errorMessage?: string;
}

/**
 * Validates custom word pair submission (2–30 chars each).
 * Supports multi-word real-world entries like "Burj Khalifa".
 */
export function validateWordPairSubmission(
  categoryId: CategoryId | null,
  rawVillagerWord: string,
  rawSpyWord: string,
): WordPairValidationResult {
  if (!categoryId) {
    return {
      ok: false,
      villagerWord: '',
      spyWord: '',
      errorMessage: 'Please select a theme category first.',
    };
  }

  const villagerCheck = sanitizeSubmittedWord(rawVillagerWord);
  if (!villagerCheck.ok) {
    return {
      ok: false,
      villagerWord: villagerCheck.value,
      spyWord: '',
      errorMessage: `Villager Word: ${villagerCheck.reason}`,
    };
  }

  const spyCheck = sanitizeSubmittedWord(rawSpyWord);
  if (!spyCheck.ok) {
    return {
      ok: false,
      villagerWord: villagerCheck.value,
      spyWord: spyCheck.value,
      errorMessage: `Spy Word: ${spyCheck.reason}`,
    };
  }

  if (villagerCheck.value.toLowerCase() === spyCheck.value.toLowerCase()) {
    return {
      ok: false,
      villagerWord: villagerCheck.value,
      spyWord: spyCheck.value,
      errorMessage: 'Villager Word and Spy Word cannot be identical.',
    };
  }

  return {
    ok: true,
    villagerWord: villagerCheck.value,
    spyWord: spyCheck.value,
  };
}
