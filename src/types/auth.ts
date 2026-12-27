import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';
export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Legend';

export type AuthProvider = 'guest' | 'google' | 'phone';

export type GenderOption = 'male' | 'female' | 'non_binary' | 'prefer_not_to_say' | 'custom';

export interface PlayerProfile {
  id: string;
  playerTag: string;
  displayName: string;
  avatarId: string;
  dpUri: string | null;
  badgeId: string;
  equippedCosmetics?: PublicCosmeticShowcase;
  rank: RankTier;
  rankPoints: number;
  xp: number;
  level: number;
  wins?: number;
  matchesPlayed?: number;
  lastAdminOverrideAt?: number | null;
  dob: string | null; // YYYY-MM-DD
  gender: GenderOption | null;
  customGender: string | null;
  authProvider: AuthProvider;
  email: string | null;
  phone: string | null;
  profileComplete: boolean;
  isGuest: boolean;
}

export interface AdminOverrideInput {
  level?: number;
  xp?: number;
  rank?: RankTier;
  rankPoints?: number;
  wins?: number;
  matchesPlayed?: number;
}

export interface ProfileUpdateInput {
  displayName?: string;
  avatarId?: string;
  dpUri?: string | null;
  badgeId?: string;
  dob?: string | null;
  gender?: GenderOption | null;
  customGender?: string | null;
}

export interface XpProgressSnapshot {
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressRatio: number; // 0..1
}

export interface XpAwardResult {
  ok: boolean;
  profile?: PlayerProfile;
  xpAwarded: number;
  leveledUp: boolean;
  previousLevel: number;
  newLevel: number;
  errorCode?: 'DUPLICATE_REQUEST' | 'INVALID_AMOUNT' | 'NOT_AUTHENTICATED';
  errorMessage?: string;
}

export interface AuthState {
  status: 'idle' | 'loading' | 'authenticated' | 'error';
  player: PlayerProfile | null;
  errorMessage: string | null;
}
