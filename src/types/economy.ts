export type TransactionKind =
  | 'daily_checkin'
  | 'rewarded_ad'
  | 'ranked_entry'
  | 'early_exit_penalty'
  | 'match_reward'
  | 'cosmetic_purchase'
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

export interface CosmeticItem {
  id: string;
  kind: 'avatar' | 'badge';
  name: string;
  symbol: string;
  accentColor: string;
  price: number;
  description: string;
}

export interface CoinWalletState {
  balance: number;
  dailyCheckInClaimedDate: string | null; // YYYY-MM-DD
  dailyStreak: number;
  ownedAvatarIds: string[];
  ownedBadgeIds: string[];
  equippedAvatarId: string;
  equippedBadgeId: string;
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

export interface LeaderboardEntry {
  playerId: string;
  displayName: string;
  avatarId: string;
  rank: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Legend';
  rankPoints: number;
  wins: number;
  isCurrentUser?: boolean;
}
