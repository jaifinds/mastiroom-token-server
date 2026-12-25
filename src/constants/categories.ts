import type { CategoryDefinition, CategoryId } from '@/types';

export const CATEGORIES: readonly CategoryDefinition[] = [
  { id: 'food', label: 'Food', emoji: '🍜', tagline: 'Dishes, drinks & snacks' },
  { id: 'life', label: 'Life', emoji: '🏠', tagline: 'Everyday objects & routines' },
  { id: 'nature', label: 'Nature', emoji: '🌿', tagline: 'Weather, wildlife & outdoors' },
  { id: 'entertainment', label: 'Entertainment', emoji: '🎬', tagline: 'Movies, games & music' },
  { id: 'desi_culture', label: 'Desi Culture', emoji: '🪔', tagline: 'Chai, festivals & street vibes' },
] as const;

export const CATEGORY_BY_ID: Record<CategoryId, CategoryDefinition> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryDefinition>,
);

export function createEmptyCategoryVoteCounts(): Record<CategoryId, number> {
  return {
    food: 0,
    life: 0,
    nature: 0,
    entertainment: 0,
    desi_culture: 0,
  };
}
