import type { CategoryId } from './game';

export type TaskTab = 'daily' | 'growth';

export interface TaskDefinition {
  id: string;
  tab: TaskTab;
  title: string;
  subtitle: string;
  target: number;
  rewardCoins: number;
  rewardActiveness: number;
  rewardXp: number;
  metric: 'login' | 'roundsPlayed' | 'wins' | 'wordsSubmitted' | 'friendsAction' | 'level';
}

export interface TaskMilestoneChest {
  threshold: 10 | 40 | 70 | 100;
  rewardCoins: number;
  rewardXp: number;
  label: string;
}

export interface CustomWordSubmission {
  id: string;
  categoryId: CategoryId;
  villagerWord: string;
  spyWord: string;
  submittedBy: string;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: number;
  submittedAt: number;
}

export interface TaskProgressCounters {
  roundsPlayed: number;
  wins: number;
  wordsSubmitted: number;
  friendsAction: number;
  level: number;
}
