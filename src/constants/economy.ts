import type { CosmeticItem, LeaderboardEntry } from '@/types';

export const STAKES_CONFIG = {
  classic: { id: 'classic', label: 'Classic', entryFee: 5, prizeMultiplier: 2, description: '5 Coins entry • Win 2x (10 Coins) • Loss 0 Coins' },
  ranked: { id: 'ranked', label: 'Ranked', entryFee: 10, prizeMultiplier: 2, description: '10 Coins entry • Win 2x (20 Coins) • Loss 0 Coins' },
} as const;

export const REWARDED_AD_STREAK_CONFIG = {
  maxAdsPerStreak: 3,
  rewardsByStep: [15, 20, 30] as const,
  interAdDelaySeconds: 2,
  cooldownSeconds: 60,
} as const;

export const ECONOMY_CONFIG = {
  startingBalance: 20,
  dailyCheckInReward: 15,
  dailyStreakBonus: 5,
  rewardedAdCoins: REWARDED_AD_STREAK_CONFIG.rewardsByStep[0],
  classicEntryFee: STAKES_CONFIG.classic.entryFee,
  rankedEntryFee: STAKES_CONFIG.ranked.entryFee,
  earlyExitPenaltyCoins: 10,
  rankedPrizePool: STAKES_CONFIG.ranked.entryFee * STAKES_CONFIG.ranked.prizeMultiplier,
  // Strict 2x entry win payout, 0 coins on loss (zero consolation refund)
  quickCivilianWinReward: STAKES_CONFIG.classic.entryFee * 2,
  quickSpyWinReward: STAKES_CONFIG.classic.entryFee * 2,
  quickParticipationReward: 0,
  rankedCivilianWinReward: STAKES_CONFIG.ranked.entryFee * 2,
  rankedSpyWinReward: STAKES_CONFIG.ranked.entryFee * 2,
} as const;

export const GAME_ROOM_CONFIG = {
  minPlayers: 3,
  maxPlayers: 6,
} as const;

export const XP_CONFIG = {
  roundCompleteXp: 40,
  civilianWinBonusXp: 35,
  spyWinBonusXp: 70,
  dailyCheckInXp: 25,
  maxAwardPerEvent: 200,
} as const;

export const GAME_TIMERS = {
  lobbyAutoStartMs: 1500,
  categoryVoteSeconds: 6,
  wordRevealSeconds: 3,
  speakerTurnSeconds: 20,
  discussionSeconds: 45,
  playerVoteSeconds: 20,
} as const;

export const COSMETIC_CATALOG: readonly CosmeticItem[] = [
  // Avatars
  {
    id: 'av-sky',
    kind: 'avatar',
    name: 'Sky Fox',
    symbol: '🦊',
    accentColor: '#48A9FF',
    price: 0,
    description: 'Starter playful mascot.',
  },
  {
    id: 'av-mint',
    kind: 'avatar',
    name: 'Mint Panda',
    symbol: '🐼',
    accentColor: '#18C784',
    price: 0,
    description: 'Calm, observant starter.',
  },
  {
    id: 'av-coral',
    kind: 'avatar',
    name: 'Coral Tiger',
    symbol: '🐯',
    accentColor: '#FF6B6B',
    price: 150,
    description: 'Bold voice-room striker.',
  },
  {
    id: 'av-amber',
    kind: 'avatar',
    name: 'Gold Lion',
    symbol: '🦁',
    accentColor: '#F5B014',
    price: 250,
    description: 'Classic high-energy host.',
  },
  {
    id: 'av-indigo',
    kind: 'avatar',
    name: 'Night Owl',
    symbol: '🦉',
    accentColor: '#5B6CFF',
    price: 300,
    description: 'Reads every pause and clue.',
  },
  {
    id: 'av-teal',
    kind: 'avatar',
    name: 'Ocean Otter',
    symbol: '🦦',
    accentColor: '#0FB5BA',
    price: 200,
    description: 'Cool under voting pressure.',
  },
  // Badges
  {
    id: 'bd-mic',
    kind: 'badge',
    name: 'Fresh Voice',
    symbol: '🎙️',
    accentColor: '#1976F5',
    price: 0,
    description: 'Default MastiRoom speaker pin.',
  },
  {
    id: 'bd-crown',
    kind: 'badge',
    name: 'Honor Crown',
    symbol: '👑',
    accentColor: '#F5B014',
    price: 280,
    description: 'Gold crest for bold bluffs.',
  },
  {
    id: 'bd-detective',
    kind: 'badge',
    name: 'Sharp Eye',
    symbol: '🔍',
    accentColor: '#17B978',
    price: 180,
    description: 'Spot the Spy in one clue.',
  },
  {
    id: 'bd-flame',
    kind: 'badge',
    name: 'Hot Streak',
    symbol: '🔥',
    accentColor: '#E84545',
    price: 220,
    description: 'Light up the 6-player stage.',
  },
] as const;

export const DEFAULT_AVATAR_ID = 'av-sky';
export const DEFAULT_BADGE_ID = 'bd-mic';

export const SEED_LEADERBOARD: readonly LeaderboardEntry[] = [
  { playerId: 'lb-1', displayName: 'Aarav', avatarId: 'av-amber', rank: 'Legend', rankPoints: 2840, wins: 64 },
  { playerId: 'lb-2', displayName: 'Meera', avatarId: 'av-indigo', rank: 'Diamond', rankPoints: 2410, wins: 51 },
  { playerId: 'lb-3', displayName: 'Kabir', avatarId: 'av-coral', rank: 'Platinum', rankPoints: 1985, wins: 39 },
  { playerId: 'lb-4', displayName: 'Diya', avatarId: 'av-teal', rank: 'Gold', rankPoints: 1620, wins: 28 },
  { playerId: 'lb-5', displayName: 'Rohan', avatarId: 'av-mint', rank: 'Silver', rankPoints: 1210, wins: 19 },
] as const;

export function getCosmeticById(id: string): CosmeticItem {
  const found = COSMETIC_CATALOG.find((item) => item.id === id);
  if (found) return found;
  return COSMETIC_CATALOG[0];
}
