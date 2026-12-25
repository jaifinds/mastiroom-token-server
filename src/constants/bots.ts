import type { RankTier } from '@/types';

export interface MockBotTemplate {
  id: string;
  playerTag: string;
  displayName: string;
  avatarId: string;
  badgeId: string;
  rank: RankTier;
  level: number;
}

export const MOCK_BOTS: readonly MockBotTemplate[] = [
  { id: 'bot-ananya', playerTag: 'SPY-2041', displayName: 'Ananya', avatarId: 'av-coral', badgeId: 'bd-detective', rank: 'Platinum', level: 11 },
  { id: 'bot-vikram', playerTag: 'SPY-7710', displayName: 'Vikram', avatarId: 'av-amber', badgeId: 'bd-crown', rank: 'Legend', level: 24 },
  { id: 'bot-sana', playerTag: 'SPY-3392', displayName: 'Sana', avatarId: 'av-mint', badgeId: 'bd-mic', rank: 'Gold', level: 8 },
  { id: 'bot-neel', playerTag: 'SPY-6520', displayName: 'Neel', avatarId: 'av-indigo', badgeId: 'bd-flame', rank: 'Diamond', level: 16 },
  { id: 'bot-tara', playerTag: 'SPY-5184', displayName: 'Tara', avatarId: 'av-teal', badgeId: 'bd-mic', rank: 'Silver', level: 5 },
] as const;

export const HIGH_RANKS: ReadonlySet<RankTier> = new Set<RankTier>([
  'Platinum',
  'Diamond',
  'Legend',
]);
