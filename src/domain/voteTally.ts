import { CATEGORIES, createEmptyCategoryVoteCounts } from '@/constants';
import type { CategoryId } from '@/types';

export function countCategoryVotes(
  votesByPlayer: Readonly<Record<string, CategoryId>>,
): Record<CategoryId, number> {
  const counts = createEmptyCategoryVoteCounts();
  for (const categoryId of Object.values(votesByPlayer)) {
    if (categoryId in counts) {
      counts[categoryId] += 1;
    }
  }
  return counts;
}

export function resolveWinningCategory(
  counts: Readonly<Record<CategoryId, number>>,
  tieBreakerIndex = 0,
): CategoryId {
  let maxVotes = -1;
  let tied: CategoryId[] = [];

  for (const category of CATEGORIES) {
    const score = counts[category.id] ?? 0;
    if (score > maxVotes) {
      maxVotes = score;
      tied = [category.id];
    } else if (score === maxVotes) {
      tied.push(category.id);
    }
  }

  if (tied.length === 0) {
    return CATEGORIES[0].id;
  }

  const safeIndex = Math.abs(tieBreakerIndex) % tied.length;
  return tied[safeIndex];
}

export interface PlayerVoteTallyResult {
  counts: Record<string, number>;
  eliminatedPlayerId: string | null;
  isTie: boolean;
}

export function tallyPlayerVotes(
  votesByVoter: Readonly<Record<string, string>>,
): PlayerVoteTallyResult {
  const counts: Record<string, number> = {};

  for (const targetId of Object.values(votesByVoter)) {
    counts[targetId] = (counts[targetId] ?? 0) + 1;
  }

  let maxVotes = 0;
  let leaders: string[] = [];

  for (const [targetId, count] of Object.entries(counts)) {
    if (count > maxVotes) {
      maxVotes = count;
      leaders = [targetId];
    } else if (count === maxVotes && count > 0) {
      leaders.push(targetId);
    }
  }

  if (leaders.length === 0) {
    return { counts, eliminatedPlayerId: null, isTie: true };
  }

  if (leaders.length > 1) {
    return { counts, eliminatedPlayerId: null, isTie: true };
  }

  return { counts, eliminatedPlayerId: leaders[0], isTie: false };
}
