export type TransactionKind =
  | 'daily_checkin'
  | 'rewarded_ad'
  | 'ranked_entry'
  | 'early_exit_penalty'
  | 'match_reward'
  | 'cosmetic_purchase'
  | 'social_gift'
  | 'gallery_dp_fee'
  | 'rename_card'
  | 'booster_purchase'
  | 'admin_override';

export interface CoinTransaction {
  id: string;
  idempotencyKey: string;
  kind: TransactionKind;
  amount: number; // positive = credit, negative = debit
  balanceAfter: number;
  description: string;
  createdAt: number;
}

export type CosmeticKind =
  | 'avatar'
  | 'animated_avatar'
  | 'badge'
  | 'frame'
  | 'entry_effect'
  | 'name_style'
  | 'profile_banner'
  | 'title'
  | 'chat_bubble'
  | 'emoji_pack'
  | 'footstep_trail';
export type CosmeticAnimStyle = 'pulse' | 'sparkle' | 'electric' | 'royal' | 'orbit' | 'flame';

export interface CosmeticItem {
  id: string;
  kind: CosmeticKind;
  name: string;
  symbol: string;
  accentColor: string;
  price: number;
  description: string;
  animatedStyle?: CosmeticAnimStyle;
}

export interface CoinWalletState {
  balance: number;
  dailyCheckInClaimedDate: string | null; // YYYY-MM-DD
  dailyStreak: number;
  ownedAvatarIds: string[];
  ownedBadgeIds: string[];
  ownedFrameIds?: string[];
  ownedEntryEffectIds?: string[];
  ownedNameStyleIds?: string[];
  ownedBannerIds?: string[];
  ownedTitleIds?: string[];
  ownedChatBubbleIds?: string[];
  ownedEmojiPackIds?: string[];
  ownedTrailIds?: string[];
  equippedAvatarId: string;
  equippedBadgeId: string;
  equippedFrameId?: string;
  equippedEntryEffectId?: string;
  equippedNameStyleId?: string;
  equippedBannerId?: string;
  equippedTitleId?: string;
  equippedChatBubbleId?: string;
  equippedTrailId?: string;
  doubleXpMatchesLeft?: number;
  customDpUnlocked?: boolean;
  customDpUri?: string | null;
  transactions: CoinTransaction[];
}

export interface EconomyResult<T = CoinWalletState> {
  ok: boolean;
  data?: T;
  errorCode?:
    | 'INSUFFICIENT_FUNDS'
    | 'ALREADY_CLAIMED'
    | 'DUPLICATE_REQUEST'
    | 'INVALID_AMOUNT'
    | 'ITEM_NOT_FOUND'
    | 'ALREADY_OWNED'
    | 'NOT_OWNED'
    | 'AD_NOT_VERIFIED'
    | 'UNAUTHORIZED_ADMIN'
    | 'NETWORK_ERROR';
  errorMessage?: string;
}

import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';

export interface LeaderboardEntry {
  playerId: string;
  displayName: string;
  avatarId: string;
  rank: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Legend';
  rankPoints: number;
  wins: number;
  isCurrentUser?: boolean;
  equippedCosmetics?: PublicCosmeticShowcase;
}
