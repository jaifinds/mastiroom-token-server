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
  eggActionCost: 1,
  roseActionCost: 1,
  customGalleryDpFee: 50,
  renameCardFee: 100,
  doubleXpBoosterCost: 80,
  doubleXpBoosterMatches: 3,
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
    description: 'Default Jokoo speaker pin.',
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
  // Animated / Looped Avatar Styles
  {
    id: 'av-loop-prism',
    kind: 'animated_avatar',
    name: 'Prism Comet',
    symbol: '💫',
    accentColor: '#6366F1',
    price: 220,
    animatedStyle: 'orbit',
    description: 'Looping orbital glow avatar.',
  },
  {
    id: 'av-loop-blaze',
    kind: 'animated_avatar',
    name: 'Solar Ember',
    symbol: '🌟',
    accentColor: '#F59E0B',
    price: 280,
    animatedStyle: 'flame',
    description: 'Warm animated star pulse.',
  },
  {
    id: 'av-loop-pulse',
    kind: 'animated_avatar',
    name: 'Cyber Wave',
    symbol: '⚡',
    accentColor: '#06B6D4',
    price: 260,
    animatedStyle: 'pulse',
    description: 'Neon looping pulse ring.',
  },
  // Avatar Frames (static & animated borders)
  {
    id: 'fr-classic',
    kind: 'frame',
    name: 'Classic Ring',
    symbol: '⭕',
    accentColor: '#FFFFFF',
    price: 0,
    description: 'Crisp starter white frame.',
  },
  {
    id: 'fr-sparkle',
    kind: 'frame',
    name: 'Starlight Glow',
    symbol: '✨',
    accentColor: '#38BDF8',
    price: 180,
    animatedStyle: 'sparkle',
    description: 'Shimmering cyan halo border.',
  },
  {
    id: 'fr-neon',
    kind: 'frame',
    name: 'Electric Pulse',
    symbol: '⚡',
    accentColor: '#22D3EE',
    price: 140,
    animatedStyle: 'electric',
    description: 'Pulsing electric neon ring.',
  },
  {
    id: 'fr-royal',
    kind: 'frame',
    name: 'Royal Crown',
    symbol: '👑',
    accentColor: '#F59E0B',
    price: 260,
    animatedStyle: 'royal',
    description: 'Animated golden prestige border.',
  },
  // Room Entry / Join Special Effects & Announcements
  {
    id: 'fx-none',
    kind: 'entry_effect',
    name: 'Standard Join',
    symbol: '🚪',
    accentColor: '#94A3B8',
    price: 0,
    description: 'Clean default entrance.',
  },
  {
    id: 'fx-sparkle',
    kind: 'entry_effect',
    name: 'Starlight Arrival',
    symbol: '🌠',
    accentColor: '#38BDF8',
    price: 160,
    animatedStyle: 'sparkle',
    description: 'Shimmering star toast on join.',
  },
  {
    id: 'fx-electric',
    kind: 'entry_effect',
    name: 'Thunder Entrance',
    symbol: '⚡',
    accentColor: '#6366F1',
    price: 260,
    animatedStyle: 'electric',
    description: 'Electric shockwave announcement.',
  },
  {
    id: 'fx-royal',
    kind: 'entry_effect',
    name: 'Royal Fanfare',
    symbol: '👑',
    accentColor: '#F59E0B',
    price: 380,
    animatedStyle: 'royal',
    description: 'Golden VIP room banner.',
  },
  // Display Name Colors / Styles
  { id: 'ns-default', kind: 'name_style', name: 'Classic White', symbol: 'Aa', accentColor: '#E2E8F0', price: 0, description: 'Clean starter name style.' },
  { id: 'ns-cyan', kind: 'name_style', name: 'Ice Cyan', symbol: 'Aa', accentColor: '#38BDF8', price: 120, description: 'Crisp electric cyan name.' },
  { id: 'ns-emerald', kind: 'name_style', name: 'Mint Legend', symbol: 'Aa', accentColor: '#34D399', price: 160, description: 'Fresh glowing emerald name.' },
  { id: 'ns-rose', kind: 'name_style', name: 'Neon Rose', symbol: 'Aa', accentColor: '#FB7185', price: 180, description: 'Vibrant neon pink name.' },
  { id: 'ns-gold', kind: 'name_style', name: 'Royal Gold', symbol: 'Aa', accentColor: '#FDE047', price: 200, animatedStyle: 'royal', description: 'Prestige golden display name.' },
  // Profile Banners / Calling Cards
  { id: 'bn-default', kind: 'profile_banner', name: 'Ice Blue', symbol: '🟦', accentColor: '#DBEAFE', price: 0, description: 'Clean starter banner.' },
  { id: 'bn-sunset', kind: 'profile_banner', name: 'Sunset Glow', symbol: '🌅', accentColor: '#F97316', price: 150, description: 'Warm coral-magenta gradient.' },
  { id: 'bn-midnight', kind: 'profile_banner', name: 'Midnight Cosmos', symbol: '🌌', accentColor: '#312E81', price: 220, description: 'Deep indigo night card.' },
  { id: 'bn-gold', kind: 'profile_banner', name: 'Imperial Gold', symbol: '✨', accentColor: '#D97706', price: 300, animatedStyle: 'royal', description: 'Golden VIP calling card.' },
  // Equipable Titles / Prestige Tags
  { id: 'tt-none', kind: 'title', name: 'No Title', symbol: '—', accentColor: '#94A3B8', price: 0, description: 'Hide title badge.' },
  { id: 'tt-mvp', kind: 'title', name: 'MVP', symbol: '🏅', accentColor: '#0EA5E9', price: 180, description: 'Show MVP tag on profile.' },
  { id: 'tt-trickster', kind: 'title', name: 'Trickster', symbol: '🎭', accentColor: '#A855F7', price: 200, description: 'Bluff master tag.' },
  { id: 'tt-phantom', kind: 'title', name: 'Phantom', symbol: '👻', accentColor: '#1E293B', price: 240, description: 'Stealth Hide & Seek tag.' },
  { id: 'tt-king', kind: 'title', name: 'King', symbol: '👑', accentColor: '#F59E0B', price: 320, animatedStyle: 'royal', description: 'Top table royalty tag.' },
  // Chat Bubbles
  { id: 'cb-default', kind: 'chat_bubble', name: 'Clean Chat', symbol: '💬', accentColor: '#94A3B8', price: 0, description: 'Standard translucent text.' },
  { id: 'cb-neon', kind: 'chat_bubble', name: 'Neon Cyan', symbol: '💠', accentColor: '#38BDF8', price: 140, description: 'Electric cyan chat highlight.' },
  { id: 'cb-crimson', kind: 'chat_bubble', name: 'Crimson Glow', symbol: '🔥', accentColor: '#FB7185', price: 180, description: 'Standout rose-red chat tint.' },
  { id: 'cb-gold', kind: 'chat_bubble', name: 'VIP Gold', symbol: '⭐', accentColor: '#FDE047', price: 240, animatedStyle: 'royal', description: 'Golden message bubble.' },
  // Quick Emoji Packs
  { id: 'ep-starter', kind: 'emoji_pack', name: 'Starter Pack', symbol: '😂', accentColor: '#38BDF8', price: 0, description: '6 core room reactions.' },
  { id: 'ep-hype', kind: 'emoji_pack', name: 'Hype Pack', symbol: '🚀', accentColor: '#6366F1', price: 120, description: 'Adds 🚀 💎 ⚡ 🤯 💯 🙌' },
  { id: 'ep-royal', kind: 'emoji_pack', name: 'Royal Pack', symbol: '👑', accentColor: '#F59E0B', price: 200, description: 'Adds 👑 🏆 🎭 🌟 🕵️ 😎' },
  // 3D Movement / Footstep Trails
  { id: 'tr-dust', kind: 'footstep_trail', name: 'Classic Dust', symbol: '💨', accentColor: '#E2E8F0', price: 0, description: 'Standard soft footstep puffs.' },
  { id: 'tr-spark', kind: 'footstep_trail', name: 'Golden Sparks', symbol: '✨', accentColor: '#FDE047', price: 160, animatedStyle: 'sparkle', description: 'Gold-tinted 3D sprint puffs.' },
  { id: 'tr-frost', kind: 'footstep_trail', name: 'Frost Trail', symbol: '❄️', accentColor: '#38BDF8', price: 180, animatedStyle: 'electric', description: 'Icy cyan 3D footsteps.' },
  { id: 'tr-flame', kind: 'footstep_trail', name: 'Ember Steps', symbol: '🔥', accentColor: '#F97316', price: 240, animatedStyle: 'flame', description: 'Fiery orange 3D dash trail.' },
] as const;

export const DEFAULT_AVATAR_ID = 'av-sky';
export const DEFAULT_BADGE_ID = 'bd-mic';
export const DEFAULT_FRAME_ID = 'fr-classic';
export const DEFAULT_ENTRY_EFFECT_ID = 'fx-none';
export const DEFAULT_NAME_STYLE_ID = 'ns-default';
export const DEFAULT_BANNER_ID = 'bn-default';
export const DEFAULT_TITLE_ID = 'tt-none';
export const DEFAULT_CHAT_BUBBLE_ID = 'cb-default';
export const DEFAULT_EMOJI_PACK_ID = 'ep-starter';
export const DEFAULT_TRAIL_ID = 'tr-dust';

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
