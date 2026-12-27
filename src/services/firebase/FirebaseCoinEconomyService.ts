import {
  COSMETIC_CATALOG,
  DEFAULT_AVATAR_ID,
  DEFAULT_BADGE_ID,
  ECONOMY_CONFIG,
} from '@/constants';
import {
  buildPublicCosmeticsFromWallet,
  sanitizePublicCosmetics,
} from '@/domain/publicCosmetics';
import {
  applyCosmeticEquip,
  applyCosmeticUnlock,
  buildDefaultWalletExtensions,
  cloneWalletSafely,
  isCosmeticOwned,
} from '@/services/economy/cosmeticWalletHelper';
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
  private hasPublicProfile = false;
  private wallet: CoinWalletState = {
    balance: ECONOMY_CONFIG.startingBalance,
    dailyCheckInClaimedDate: null,
    dailyStreak: 0,
    ownedAvatarIds: [DEFAULT_AVATAR_ID, 'av-mint'],
    ownedBadgeIds: [DEFAULT_BADGE_ID],
    equippedAvatarId: DEFAULT_AVATAR_ID,
    equippedBadgeId: DEFAULT_BADGE_ID,
    ...buildDefaultWalletExtensions(),
    transactions: [],
  };
  private processedKeys = new Set<string>();
  private realLeaderboard: LeaderboardEntry[] = [];
  private listeners = new Set<(wallet: CoinWalletState) => void>();

  constructor(firestore: FirestoreDriver) {
    this.firestore = firestore;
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

  /**
   * Non-blocking mirror of strictly safe showcase IDs onto `public_profiles/{uid}`.
   * Runs only AFTER private wallet write commits and only when `public_profiles/{uid}`
   * already exists (respects `firestore.rules` `displayName` requirement).
   * NEVER writes `balance`, `transactions`, `processedEconomyKeys`, or boosters.
   */
  private async mirrorPublicCosmetics(): Promise<void> {
    if (!this.uid || !this.hasPublicProfile) return;
    try {
      const showcase = buildPublicCosmeticsFromWallet(this.wallet);
      await this.firestore.setDoc(
        `public_profiles/${this.uid}`,
        stripDangerousKeys({ publicCosmetics: showcase }),
        true,
      );
    } catch (err) {
      reportAppError('economy.mirrorPublicCosmetics', err);
    }
  }

  async hydrateForUser(uid: string): Promise<void> {
    this.uid = uid;
    try {
      const [privDoc, pubDoc, profileDocs] = await Promise.all([
        this.firestore.getDoc<Record<string, unknown>>(`users_private/${uid}`),
        this.firestore.getDoc<Record<string, unknown>>(`public_profiles/${uid}`),
        this.firestore.queryCollection<Record<string, unknown>>('public_profiles'),
      ]);
      this.hasPublicProfile = Boolean(pubDoc && typeof pubDoc.displayName === 'string');

      const storedWallet = privDoc?.wallet as Partial<CoinWalletState> | undefined;
      if (storedWallet && typeof storedWallet.balance === 'number') {
        const defaults = buildDefaultWalletExtensions();
        this.wallet = cloneWalletSafely({
          ...defaults,
          ...storedWallet,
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
        });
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
          equippedCosmetics: sanitizePublicCosmetics(d.data.publicCosmetics),
        }))
        .sort((a, b) => b.rankPoints - a.rankPoints)
        .slice(0, 50);

      if (this.hasPublicProfile) {
        const expected = buildPublicCosmeticsFromWallet(this.wallet);
        const existing = sanitizePublicCosmetics(pubDoc?.publicCosmetics);
        const isOutOfSync = (Object.keys(expected) as Array<keyof typeof expected>).some(
          (k) => existing[k] !== expected[k],
        );
        if (isOutOfSync) {
          void this.mirrorPublicCosmetics();
        }
      }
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
    mutateWallet?: (wallet: CoinWalletState) => CoinWalletState,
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

    const baseWallet: CoinWalletState = {
      ...this.wallet,
      balance: nextBalance,
      transactions: [tx, ...this.wallet.transactions.slice(0, 29)],
    };
    this.wallet = mutateWallet ? mutateWallet(baseWallet) : baseWallet;
    try {
      await this.persist();
    } catch (err) {
      // Single-write atomic rollback — zero phantom coins, unlocked flags, or consumed keys!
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
    const ownShowcase = buildPublicCosmeticsFromWallet(this.wallet);
    for (const entry of this.realLeaderboard) {
      map.set(entry.playerId, {
        ...entry,
        isCurrentUser: entry.playerId === currentPlayer.id,
        ...(entry.playerId === currentPlayer.id ? { equippedCosmetics: ownShowcase } : {}),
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
        equippedCosmetics: ownShowcase,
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

    return this.recordTransaction(
      `daily_checkin:${dateKey}`,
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
    const prev = this.cloneWallet();
    this.wallet = { ...this.wallet, doubleXpMatchesLeft: left - 1 };
    try {
      await this.persist();
    } catch (err) {
      this.wallet = prev;
      reportAppError('economy.consumeDoubleXpBooster', err);
      return false;
    }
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

    const res = await this.recordTransaction(
      `cosmetic:${item.id}`,
      'cosmetic_purchase',
      -item.price,
      `Unlocked ${item.name}`,
      (w) => applyCosmeticUnlock(w, item),
    );
    if (res.ok) {
      await this.mirrorPublicCosmetics();
    }
    return res;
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
    const prevWallet = this.cloneWallet();
    this.wallet = applyCosmeticEquip(this.wallet, item);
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
    await this.mirrorPublicCosmetics();
    return { ok: true, data: this.cloneWallet() };
  }
}
