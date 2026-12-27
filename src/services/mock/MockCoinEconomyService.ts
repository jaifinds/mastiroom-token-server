import {
  COSMETIC_CATALOG,
  DEFAULT_AVATAR_ID,
  DEFAULT_BADGE_ID,
  ECONOMY_CONFIG,
  SEED_LEADERBOARD,
} from '@/constants';
import {
  applyCosmeticEquip,
  applyCosmeticUnlock,
  buildDefaultWalletExtensions,
  cloneWalletSafely,
  isCosmeticOwned,
} from '@/services/economy/cosmeticWalletHelper';
import type { CoinEconomyService } from '@/services/interfaces';
import type {
  CoinTransaction,
  CoinWalletState,
  CosmeticItem,
  EconomyResult,
  LeaderboardEntry,
} from '@/types';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Authoritative local mock CoinEconomyService.
 * Enforces:
 * - No negative balances
 * - Idempotency keys for every credit/debit (blocks duplicate claims & double-clicks)
 * - Verified reward token required for rewarded ad credits
 * - Single daily check-in per calendar day
 */
export class MockCoinEconomyService implements CoinEconomyService {
  private wallet: CoinWalletState;
  private processedKeys = new Set<string>();
  private listeners = new Set<(wallet: CoinWalletState) => void>();

  constructor(initialBalance: number = ECONOMY_CONFIG.startingBalance) {
    this.wallet = {
      balance: Math.max(0, Math.floor(initialBalance)),
      dailyCheckInClaimedDate: null,
      dailyStreak: 0,
      ownedAvatarIds: [DEFAULT_AVATAR_ID, 'av-mint'],
      ownedBadgeIds: [DEFAULT_BADGE_ID],
      equippedAvatarId: DEFAULT_AVATAR_ID,
      equippedBadgeId: DEFAULT_BADGE_ID,
      ...buildDefaultWalletExtensions(),
      transactions: [],
    };
  }

  private cloneWallet(): CoinWalletState {
    return cloneWalletSafely(this.wallet);
  }

  private emit(): void {
    const snap = this.cloneWallet();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private recordTransaction(
    idempotencyKey: string,
    kind: CoinTransaction['kind'],
    amount: number,
    description: string,
    mutateWallet?: (wallet: CoinWalletState) => CoinWalletState,
  ): EconomyResult {
    if (!Number.isFinite(amount) || amount === 0 || !Number.isInteger(amount)) {
      return {
        ok: false,
        errorCode: 'INVALID_AMOUNT',
        errorMessage: 'Coin amount must be a non-zero whole number.',
      };
    }

    if (this.processedKeys.has(idempotencyKey)) {
      return {
        ok: false,
        errorCode: 'DUPLICATE_REQUEST',
        errorMessage: 'This reward or transaction was already processed.',
      };
    }

    const nextBalance = this.wallet.balance + amount;
    if (nextBalance < 0) {
      return {
        ok: false,
        errorCode: 'INSUFFICIENT_FUNDS',
        errorMessage: `You need ${Math.abs(amount)} coins, but only have ${this.wallet.balance}.`,
      };
    }

    this.processedKeys.add(idempotencyKey);

    const tx: CoinTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      idempotencyKey,
      kind,
      amount,
      balanceAfter: nextBalance,
      description,
      createdAt: Date.now(),
    };

    const baseWallet: CoinWalletState = {
      ...this.wallet,
      balance: nextBalance,
      transactions: [tx, ...this.wallet.transactions.slice(0, 29)],
    };
    this.wallet = mutateWallet ? mutateWallet(baseWallet) : baseWallet;
    this.emit();

    return { ok: true, data: this.cloneWallet() };
  }

  getWallet(): CoinWalletState {
    return this.cloneWallet();
  }

  subscribe(listener: (wallet: CoinWalletState) => void): () => void {
    this.listeners.add(listener);
    listener(this.cloneWallet());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getCatalog(): readonly CosmeticItem[] {
    return COSMETIC_CATALOG;
  }

  getLeaderboard(currentPlayer: {
    id: string;
    displayName: string;
    avatarId: string;
    rank: LeaderboardEntry['rank'];
    rankPoints: number;
  }): LeaderboardEntry[] {
    const entries: LeaderboardEntry[] = [
      ...SEED_LEADERBOARD.map((e) => ({ ...e })),
      {
        playerId: currentPlayer.id,
        displayName: currentPlayer.displayName,
        avatarId: currentPlayer.avatarId,
        rank: currentPlayer.rank,
        rankPoints: currentPlayer.rankPoints,
        wins: 14,
        isCurrentUser: true,
      },
    ];
    return entries.sort((a, b) => b.rankPoints - a.rankPoints);
  }

  async claimDailyCheckIn(dateKey: string = todayKey()): Promise<EconomyResult> {
    if (this.wallet.dailyCheckInClaimedDate === dateKey) {
      return {
        ok: false,
        errorCode: 'ALREADY_CLAIMED',
        errorMessage: 'Daily check-in already claimed today. Come back tomorrow!',
      };
    }

    const nextStreak = this.wallet.dailyStreak + 1;
    const reward = ECONOMY_CONFIG.dailyCheckInReward + (nextStreak > 1 ? ECONOMY_CONFIG.dailyStreakBonus : 0);
    const idempotencyKey = `daily_checkin:${dateKey}`;

    return this.recordTransaction(
      idempotencyKey,
      'daily_checkin',
      reward,
      `Daily check-in (Day ${nextStreak})`,
      (w) => ({
        ...w,
        dailyCheckInClaimedDate: dateKey,
        dailyStreak: nextStreak,
      }),
    );
  }

  async creditRewardedAd(rewardCoins: number, rewardToken: string): Promise<EconomyResult> {
    const trimmedToken = rewardToken.trim();
    if (trimmedToken.length < 8) {
      return {
        ok: false,
        errorCode: 'AD_NOT_VERIFIED',
        errorMessage: 'Ad not completed — watch the full ad to earn coins',
      };
    }
    if (rewardCoins <= 0 || rewardCoins > 500) {
      return {
        ok: false,
        errorCode: 'INVALID_AMOUNT',
        errorMessage: 'Invalid rewarded ad coin payout.',
      };
    }

    const normalizedKey = trimmedToken.startsWith('ad:')
      ? trimmedToken
      : `ad:${trimmedToken}`;

    return this.recordTransaction(
      normalizedKey,
      'rewarded_ad',
      rewardCoins,
      `Watched rewarded video ad (+${rewardCoins})`,
    );
  }

  async deductRankedEntryFee(roomId: string, fee: number): Promise<EconomyResult> {
    if (fee <= 0) {
      return {
        ok: false,
        errorCode: 'INVALID_AMOUNT',
        errorMessage: 'Ranked entry fee must be positive.',
      };
    }

    return this.recordTransaction(
      `ranked_entry:${roomId}`,
      'ranked_entry',
      -fee,
      `Ranked room entry fee (-${fee})`,
    );
  }

  async deductEarlyExitPenalty(
    roomId: string,
    roundNumber: number,
    penalty: number = ECONOMY_CONFIG.earlyExitPenaltyCoins,
  ): Promise<EconomyResult> {
    const idempotencyKey = `early_exit:${roomId}:r${roundNumber}`;
    if (this.processedKeys.has(idempotencyKey)) {
      return {
        ok: false,
        errorCode: 'DUPLICATE_REQUEST',
        errorMessage: 'Exit penalty already applied for this round.',
      };
    }
    const requested = Math.max(0, Math.floor(penalty));
    const actualDeduction = Math.min(this.wallet.balance, requested);
    if (actualDeduction === 0) {
      this.processedKeys.add(idempotencyKey);
      return { ok: true, data: this.cloneWallet() };
    }
    return this.recordTransaction(
      idempotencyKey,
      'early_exit_penalty',
      -actualDeduction,
      `Mid-game exit penalty (-${actualDeduction})`,
    );
  }

  async creditMatchReward(
    roundKey: string,
    amount: number,
    description: string,
  ): Promise<EconomyResult> {
    if (amount <= 0) {
      return { ok: true, data: this.cloneWallet() };
    }
    return this.recordTransaction(`match_reward:${roundKey}`, 'match_reward', amount, description);
  }

  async adminSetBalance(
    newBalance: number,
    isAdminVerified: boolean,
    note = 'Admin God Mode override',
  ): Promise<EconomyResult> {
    if (!isAdminVerified) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Admin privileges required.',
      };
    }
    const clamped = Math.max(0, Math.floor(Number.isFinite(newBalance) ? newBalance : 0));
    const delta = clamped - this.wallet.balance;
    const tx: CoinTransaction = {
      id: `tx-admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      idempotencyKey: `admin_override:${Date.now()}:${clamped}`,
      kind: 'admin_override',
      amount: delta,
      balanceAfter: clamped,
      description: note,
      createdAt: Date.now(),
    };
    this.wallet = {
      ...this.wallet,
      balance: clamped,
      transactions: [tx, ...this.wallet.transactions.slice(0, 29)],
    };
    this.emit();
    return { ok: true, data: this.cloneWallet() };
  }

  async spendGoldAction(
    idempotencyKey: string,
    amount: number,
    kind: 'social_gift' | 'gallery_dp_fee' | 'rename_card' | 'booster_purchase',
    description: string,
    metadata?: { dpUri?: string },
  ): Promise<EconomyResult> {
    if (!Number.isInteger(amount) || amount <= 0) {
      return {
        ok: false,
        errorCode: 'INVALID_AMOUNT',
        errorMessage: 'Gold cost must be a positive whole number.',
      };
    }
    const cleanDpUri =
      metadata?.dpUri && /^(file|content|https):\/\//i.test(metadata.dpUri.trim())
        ? metadata.dpUri.trim()
        : undefined;
    return this.recordTransaction(
      idempotencyKey,
      kind,
      -amount,
      description,
      kind === 'gallery_dp_fee'
        ? (w) => ({
            ...w,
            customDpUnlocked: true,
            ...(cleanDpUri ? { customDpUri: cleanDpUri } : {}),
          })
        : undefined,
    );
  }

  async purchaseDoubleXpBooster(idempotencyKey: string): Promise<EconomyResult> {
    return this.recordTransaction(
      idempotencyKey,
      'booster_purchase',
      -ECONOMY_CONFIG.doubleXpBoosterCost,
      `2x XP Booster (${ECONOMY_CONFIG.doubleXpBoosterMatches} matches)`,
      (w) => ({
        ...w,
        doubleXpMatchesLeft:
          (w.doubleXpMatchesLeft ?? 0) + ECONOMY_CONFIG.doubleXpBoosterMatches,
      }),
    );
  }

  async consumeDoubleXpBooster(): Promise<boolean> {
    const left = this.wallet.doubleXpMatchesLeft ?? 0;
    if (left <= 0) return false;
    this.wallet = { ...this.wallet, doubleXpMatchesLeft: left - 1 };
    this.emit();
    return true;
  }

  async purchaseCosmetic(itemId: string): Promise<EconomyResult> {
    const item = COSMETIC_CATALOG.find((c) => c.id === itemId);
    if (!item) {
      return {
        ok: false,
        errorCode: 'ITEM_NOT_FOUND',
        errorMessage: 'Cosmetic item does not exist.',
      };
    }
    if (isCosmeticOwned(this.wallet, item)) {
      return {
        ok: false,
        errorCode: 'ALREADY_OWNED',
        errorMessage: `You already own ${item.name}.`,
      };
    }
    return this.recordTransaction(
      `cosmetic:${item.id}`,
      'cosmetic_purchase',
      -item.price,
      `Unlocked ${item.name}`,
      (w) => applyCosmeticUnlock(w, item),
    );
  }

  async equipCosmetic(itemId: string): Promise<EconomyResult> {
    const item = COSMETIC_CATALOG.find((c) => c.id === itemId);
    if (!item) {
      return {
        ok: false,
        errorCode: 'ITEM_NOT_FOUND',
        errorMessage: 'Cosmetic item does not exist.',
      };
    }
    if (!isCosmeticOwned(this.wallet, item)) {
      return {
        ok: false,
        errorCode: 'NOT_OWNED',
        errorMessage: `Unlock ${item.name} before equipping it.`,
      };
    }
    this.wallet = applyCosmeticEquip(this.wallet, item);
    this.emit();
    return { ok: true, data: this.cloneWallet() };
  }
}
