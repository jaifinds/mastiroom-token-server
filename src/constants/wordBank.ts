import type { CategoryId, WordPair } from '@/types';

/**
 * Curated closely-related word pairs so the Spy blends in convincingly.
 * SECURITY NOTE: In production, this bank lives exclusively on the authoritative
 * game server / Cloud Functions and is never bundled into the client binary.
 */
export const WORD_BANK: Record<CategoryId, readonly WordPair[]> = {
  food: [
    { id: 'food-1', categoryId: 'food', civilianWord: 'Coffee', spyWord: 'Tea' },
    { id: 'food-2', categoryId: 'food', civilianWord: 'Pizza', spyWord: 'Garlic Bread' },
    { id: 'food-3', categoryId: 'food', civilianWord: 'Burger', spyWord: 'Sandwich' },
    { id: 'food-4', categoryId: 'food', civilianWord: 'Ice Cream', spyWord: 'Gelato' },
    { id: 'food-5', categoryId: 'food', civilianWord: 'Mango', spyWord: 'Papaya' },
    { id: 'food-6', categoryId: 'food', civilianWord: 'Noodles', spyWord: 'Pasta' },
  ],
  life: [
    { id: 'life-1', categoryId: 'life', civilianWord: 'Umbrella', spyWord: 'Raincoat' },
    { id: 'life-2', categoryId: 'life', civilianWord: 'Alarm Clock', spyWord: 'Stopwatch' },
    { id: 'life-3', categoryId: 'life', civilianWord: 'Notebook', spyWord: 'Diary' },
    { id: 'life-4', categoryId: 'life', civilianWord: 'Sunglasses', spyWord: 'Goggles' },
    { id: 'life-5', categoryId: 'life', civilianWord: 'Backpack', spyWord: 'Suitcase' },
    { id: 'life-6', categoryId: 'life', civilianWord: 'Pillow', spyWord: 'Cushion' },
  ],
  nature: [
    { id: 'nature-1', categoryId: 'nature', civilianWord: 'River', spyWord: 'Stream' },
    { id: 'nature-2', categoryId: 'nature', civilianWord: 'Thunder', spyWord: 'Lightning' },
    { id: 'nature-3', categoryId: 'nature', civilianWord: 'Mountain', spyWord: 'Volcano' },
    { id: 'nature-4', categoryId: 'nature', civilianWord: 'Ocean', spyWord: 'Lake' },
    { id: 'nature-5', categoryId: 'nature', civilianWord: 'Tiger', spyWord: 'Leopard' },
    { id: 'nature-6', categoryId: 'nature', civilianWord: 'Rainbow', spyWord: 'Sunset' },
  ],
  entertainment: [
    { id: 'ent-1', categoryId: 'entertainment', civilianWord: 'Cinema', spyWord: 'Theatre' },
    { id: 'ent-2', categoryId: 'entertainment', civilianWord: 'Guitar', spyWord: 'Ukulele' },
    { id: 'ent-3', categoryId: 'entertainment', civilianWord: 'Podcast', spyWord: 'Audiobook' },
    { id: 'ent-4', categoryId: 'entertainment', civilianWord: 'Chess', spyWord: 'Checkers' },
    { id: 'ent-5', categoryId: 'entertainment', civilianWord: 'Concert', spyWord: 'Festival' },
    { id: 'ent-6', categoryId: 'entertainment', civilianWord: 'Headphones', spyWord: 'Earbuds' },
  ],
  desi_culture: [
    { id: 'desi-1', categoryId: 'desi_culture', civilianWord: 'Masala Chai', spyWord: 'Filter Coffee' },
    { id: 'desi-2', categoryId: 'desi_culture', civilianWord: 'Samosa', spyWord: 'Kachori' },
    { id: 'desi-3', categoryId: 'desi_culture', civilianWord: 'Biryani', spyWord: 'Pulao' },
    { id: 'desi-4', categoryId: 'desi_culture', civilianWord: 'Diwali', spyWord: 'Holi' },
    { id: 'desi-5', categoryId: 'desi_culture', civilianWord: 'Auto Rickshaw', spyWord: 'E-Rickshaw' },
    { id: 'desi-6', categoryId: 'desi_culture', civilianWord: 'Dosa', spyWord: 'Uttapam' },
  ],
};
