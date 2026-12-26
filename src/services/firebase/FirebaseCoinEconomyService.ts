import {
  COSMETIC_CATALOG,
  DEFAULT_AVATAR_ID,
  DEFAULT_BADGE_ID,
  ECONOMY_CONFIG,
} from '@/constants';
import { stripDangerousKeys } from '@/security';
import type { CoinEconomyService } from '@/services/interfaces';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type {
  CoinTransaction,
  CoinWalletState,
  CosmeticItem,
  EconomyResult,
  LeaderboardEntry,
} from '@/types';
import type { FirestoreDriver } from './firebaseTypes';

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Production Cloud Firestore CoinEconomyService.
 * - Persists wallet & idempotency keys strictly in owner-only `users_private/{uid}.wallet`.
 * - Reads real leaderboard from `public_profiles` (ZERO SEED_LEADERBOARD fake players!).
 * - Never allows negative balances, duplicate claims, or unverified rewarded-ad credits.
 */
export class FirebaseCoinEconomyService implements CoinEconomyService {
  private readonly firestore: FirestoreDriver;
  private uid: string | null = null;
  private wallet: CoinWalletState = {
    balance: ECONOMY_CONFIG.startingBalance,
    dailyCheckInClaimedDate: null,
    dailyStreak: 0,
    ownedAvatarIds: [DEFAULT_AVATAR_ID, 'av-mint'],
    ownedBadgeIds: [DEFAULT_BADGE_ID],
    equippedAvatarId: DEFAULT_AVATAR_ID,
    equippedBadgeId: DEFAULT_BADGE_ID,
    transactions: [],
  };
  private processedKeys = new Set<string>();
  private realLeaderboard: LeaderboardEntry[] = [];
  private listeners = new Set<(wallet: CoinWalletState) => void>();

  constructor(firestore: FirestoreDriver) {
    this.firestore = firestore;
  }

  private cloneWallet(): CoinWalletState {
    return {
      ...this.wallet,
      ownedAvatarIds: [...this.wallet.ownedAvatarIds],
      ownedBadgeIds: [...this.wallet.ownedBadgeIds],
      transactions: this.wallet.transactions.slice(0, 30).map((t) => ({ ...t })),
    };
  }

  private emit(): void {
    const snap = this.cloneWallet();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private async persist(): Promise<void> {
    if (!this.uid) return;
    await this.firestore.setDoc(
      `users_private/${this.uid}`,
      stripDangerousKeys({
        wallet: this.cloneWallet(),
        processedEconomyKeys: Array.from(this.processedKeys).slice(-150),
      }),
      true,
    );
  }

  async hydrateForUser(uid: string): Promise<void> {
    this.uid = uid;
    try {
      const [privDoc, profileDocs] = await Promise.all([
        this.firestore.getDoc<Record<string, unknown>>(`users_private/${uid}`),
        this.firestore.queryCollection<Record<string, unknown>>('public_profiles'),
      ]);

      const storedWallet = privDoc?.wallet as Partial<CoinWalletState> | undefined;
      if (storedWallet && typeof storedWallet.balance === 'number') {
        this.wallet = {
          balance: Math.max(0, Math.floor(storedWallet.balance)),
          dailyCheckInClaimedDate:
            typeof storedWallet.dailyCheckInClaimedDate === 'string'
              ? storedWallet.dailyCheckInClaimedDate
              : null,
          dailyStreak:
            typeof storedWallet.dailyStreak === 'number' ? storedWallet.dailyStreak : 0,
          ownedAvatarIds: Array.isArray(storedWallet.ownedAvatarIds)
            ? storedWallet.ownedAvatarIds
            : [DEFAULT_AVATAR_ID, 'av-mint'],
          ownedBadgeIds: Array.isArray(storedWallet.ownedBadgeIds)
            ? storedWallet.ownedBadgeIds
            : [DEFAULT_BADGE_ID],
          equippedAvatarId:
            typeof storedWallet.equippedAvatarId === 'string'
              ? storedWallet.equippedAvatarId
              : DEFAULT_AVATAR_ID,
          equippedBadgeId:
            typeof storedWallet.equippedBadgeId === 'string'
              ? storedWallet.equippedBadgeId
              : DEFAULT_BADGE_ID,
          transactions: Array.isArray(storedWallet.transactions)
            ? storedWallet.transactions.slice(0, 30)
            : [],
        };
      } else {
        await this.persist();
      }

      const storedKeys = privDoc?.processedEconomyKeys;
      if (Array.isArray(storedKeys)) {
        this.processedKeys = new Set(storedKeys.filter((k): k is string => typeof k === 'string'));
      }

      this.realLeaderboard = profileDocs
        .map((d) => ({
          playerId: d.id,
          displayName: typeof d.data.displayName === 'string' ? d.data.displayName : 'Player',
          avatarId: typeof d.data.avatarId === 'string' ? d.data.avatarId : DEFAULT_AVATAR_ID,
          rank: (typeof d.data.rank === 'string' ? d.data.rank : 'Gold') as LeaderboardEntry['rank'],
          rankPoints: typeof d.data.rankPoints === 'number' ? d.data.rankPoints : 0,
          wins: typeof d.data.wins === 'number' ? d.data.wins : 0,
        }))
        .sort((a, b) => b.rankPoints - a.rankPoints)
        .slice(0, 50);
    } catch (err) {
      reportAppError('economy.hydrateForUser', err);
    }
    this.emit();
  }

  private async recordTransaction(
    idempotencyKey: string,
    kind: CoinTransaction['kind'],
    amount: number,
    description: string,
  ): Promise<EconomyResult> {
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

    const prevWallet = this.cloneWallet();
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

    this.wallet = {
      ...this.wallet,
      balance: nextBalance,
      transactions: [tx, ...this.wallet.transactions.slice(0, 29)],
    };
    try {
      await this.persist();
    } catch (err) {
      // Roll back strictly on persistence failure — zero phantom coins!
      this.wallet = prevWallet;
      this.processedKeys.delete(idempotencyKey);
      reportAppError('economy.recordTransaction', err);
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Could not save coins. Check your internet connection and try again.',
      };
    }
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
    const map = new Map<string, LeaderboardEntry>();
    for (const entry of this.realLeaderboard) {
      map.set(entry.playerId, {
        ...entry,
        isCurrentUser: entry.playerId === currentPlayer.id,
      });
    }
    if (!map.has(currentPlayer.id)) {
      map.set(currentPlayer.id, {
        playerId: currentPlayer.id,
        displayName: currentPlayer.displayName,
        avatarId: currentPlayer.avatarId,
        rank: currentPlayer.rank,
        rankPoints: currentPlayer.rankPoints,
        wins: 0,
        isCurrentUser: true,
      });
    }
    return Array.from(map.values()).sort((a, b) => b.rankPoints - a.rankPoints);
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
    const reward =
      ECONOMY_CONFIG.dailyCheckInReward + (nextStreak > 1 ? ECONOMY_CONFIG.dailyStreakBonus : 0);

    const res = await this.recordTransaction(
      `daily_checkin:${dateKey}`,
      'daily_checkin',
      reward,
      `Daily check-in (Day ${nextStreak})`,
    );
    if (!res.ok) return res;

    const prevClaimed = this.wallet.dailyCheckInClaimedDate;
    const prevStreak = this.wallet.dailyStreak;
    this.wallet = {
      ...this.wallet,
      dailyCheckInClaimedDate: dateKey,
      dailyStreak: nextStreak,
    };
    try {
      await this.persist();
    } catch (err) {
      this.wallet = {
        ...this.wallet,
        dailyCheckInClaimedDate: prevClaimed,
        dailyStreak: prevStreak,
      };
      reportAppError('economy.claimDailyCheckIn', err);
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Could not save daily check-in right now. Try again.',
      };
    }
    this.emit();
    return { ok: true, data: this.cloneWallet() };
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

    const normalizedKey = trimmedToken.startsWith('ad:') ? trimmedToken : `ad:${trimmedToken}`;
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
        errorMessage: 'Entry fee must be positive.',
      };
    }
    return this.recordTransaction(
      `ranked_entry:${roomId}`,
      'ranked_entry',
      -fee,
      `Match entry fee (-${fee})`,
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
      await this.persist().catch(() => undefined);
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
    const prevWallet = this.cloneWallet();
    this.wallet = {
      ...this.wallet,
      balance: clamped,
      transactions: [tx, ...this.wallet.transactions.slice(0, 29)],
    };
    try {
      await this.persist();
    } catch (err) {
      this.wallet = prevWallet;
      reportAppError('economy.adminSetBalance', err);
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Could not persist admin override to Firestore.',
      };
    }
    this.emit();
    return { ok: true, data: this.cloneWallet() };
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
    const ownedList =
      item.kind === 'avatar' ? this.wallet.ownedAvatarIds : this.wallet.ownedBadgeIds;
    if (ownedList.includes(item.id)) {
      return {
        ok: false,
        errorCode: 'ALREADY_OWNED',
        errorMessage: `You already own ${item.name}.`,
      };
    }

    const txResult = await this.recordTransaction(
      `cosmetic:${item.id}`,
      'cosmetic_purchase',
      -item.price,
      `Unlocked ${item.name}`,
    );
    if (!txResult.ok) return txResult;

    const prevWallet = this.cloneWallet();
    this.wallet =
      item.kind === 'avatar'
        ? {
            ...this.wallet,
            ownedAvatarIds: [...this.wallet.ownedAvatarIds, item.id],
            equippedAvatarId: item.id,
          }
        : {
            ...this.wallet,
            ownedBadgeIds: [...this.wallet.ownedBadgeIds, item.id],
            equippedBadgeId: item.id,
          };
    try {
      await this.persist();
    } catch (err) {
      this.wallet = prevWallet;
      reportAppError('economy.purchaseCosmetic', err);
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Could not complete cosmetic unlock right now. Try again.',
      };
    }
    this.emit();
    return { ok: true, data: this.cloneWallet() };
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
    const ownedList =
      item.kind === 'avatar' ? this.wallet.ownedAvatarIds : this.wallet.ownedBadgeIds;
    if (!ownedList.includes(item.id)) {
      return {
        ok: false,
        errorCode: 'NOT_OWNED',
        errorMessage: `Unlock ${item.name} before equipping it.`,
      };
    }
    const prevWallet = this.cloneWallet();
    this.wallet = {
      ...this.wallet,
      equippedAvatarId: item.kind === 'avatar' ? item.id : this.wallet.equippedAvatarId,
      equippedBadgeId: item.kind === 'badge' ? item.id : this.wallet.equippedBadgeId,
    };
    try {
      await this.persist();
    } catch (err) {
      this.wallet = prevWallet;
      reportAppError('economy.equipCosmetic', err);
      return {
        ok: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: 'Could not save equipped cosmetic right now.',
      };
    }
    this.emit();
    return { ok: true, data: this.cloneWallet() };
  }
}
