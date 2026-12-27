import type {
  CoinWalletState,
  CosmeticItem,
  EconomyResult,
  LeaderboardEntry,
} from '@/types';

/**
 * Authoritative coin economy contract (Mock now -> server-verified Cloud Functions later).
 * SECURITY INVARIANT: UI MUST NEVER mutate coin balances directly. Every credit/debit
 * is validated and recorded with an idempotency key inside this service.
 */
export interface CoinEconomyService {
  getWallet(): CoinWalletState;
  hydrateForUser?(uid: string): Promise<void>;
  subscribe(listener: (wallet: CoinWalletState) => void): () => void;
  getCatalog(): readonly CosmeticItem[];
  getLeaderboard(currentPlayer: {
    id: string;
    displayName: string;
    avatarId: string;
    rank: LeaderboardEntry['rank'];
    rankPoints: number;
  }): LeaderboardEntry[];
  claimDailyCheckIn(dateKey?: string): Promise<EconomyResult>;
  creditRewardedAd(rewardCoins: number, rewardToken: string): Promise<EconomyResult>;
  deductRankedEntryFee(roomId: string, fee: number): Promise<EconomyResult>;
  deductEarlyExitPenalty(
    roomId: string,
    roundNumber: number,
    penalty?: number,
  ): Promise<EconomyResult>;
  creditMatchReward(roundKey: string, amount: number, description: string): Promise<EconomyResult>;
  adminSetBalance?(
    newBalance: number,
    isAdminVerified: boolean,
    note?: string,
  ): Promise<EconomyResult>;
  purchaseCosmetic(itemId: string): Promise<EconomyResult>;
  equipCosmetic(itemId: string): Promise<EconomyResult>;
  spendGoldAction?(
    idempotencyKey: string,
    amount: number,
    kind: 'social_gift' | 'gallery_dp_fee' | 'rename_card' | 'booster_purchase',
    description: string,
    metadata?: { dpUri?: string },
  ): Promise<EconomyResult>;
  purchaseDoubleXpBooster?(idempotencyKey: string): Promise<EconomyResult>;
  consumeDoubleXpBooster?(): Promise<boolean>;
}
