import { useCallback, useEffect, useRef, useState } from 'react';
import { ECONOMY_CONFIG, REWARDED_AD_STREAK_CONFIG, XP_CONFIG } from '@/constants';
import { RATE_LIMIT_POLICIES, rateLimiter } from '@/security';
import { services } from '@/services/ServiceContainer';
import type { CoinWalletState, EconomyResult, LeaderboardEntry, PlayerProfile } from '@/types';

export function useWallet(player: PlayerProfile | null) {
  const [wallet, setWallet] = useState<CoinWalletState>(() => services.economy.getWallet());
  const [isAdLoading, setIsAdLoading] = useState(false);
  const [adStreakCount, setAdStreakCount] = useState(0); // 0..3 completed in current streak
  const [adCooldownUntilMs, setAdCooldownUntilMs] = useState<number | null>(null);
  const [adNextAllowedAtMs, setAdNextAllowedAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = services.economy.subscribe((next) => {
      if (mountedRef.current) {
        setWallet(next);
      }
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, []);

  // Hydrate persisted Firestore wallet + real leaderboard whenever user signs in / changes
  useEffect(() => {
    if (!player?.id) return;
    void services.economy.hydrateForUser?.(player.id);
    void services.ads.preloadRewardedAd?.();
  }, [player?.id]);

  // Tick live countdown only while an inter-ad wait or post-streak cooldown is active
  const activeWaitTargetMs = Math.max(adCooldownUntilMs ?? 0, adNextAllowedAtMs ?? 0) || null;

  useEffect(() => {
    if (!activeWaitTargetMs || activeWaitTargetMs <= Date.now()) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (adCooldownUntilMs && current >= adCooldownUntilMs) {
        setAdCooldownUntilMs(null);
        setAdStreakCount(0);
      }
      if (adNextAllowedAtMs && current >= adNextAllowedAtMs) {
        setAdNextAllowedAtMs(null);
      }
    }, 250);
    return () => clearInterval(id);
  }, [activeWaitTargetMs, adCooldownUntilMs, adNextAllowedAtMs]);

  const adWaitSecondsLeft = activeWaitTargetMs
    ? Math.max(0, Math.ceil((activeWaitTargetMs - nowMs) / 1000))
    : 0;
  const isAdOnStreakCooldown = Boolean(adCooldownUntilMs && adCooldownUntilMs > nowMs);
  const nextAdRewardCoins =
    REWARDED_AD_STREAK_CONFIG.rewardsByStep[
      Math.min(adStreakCount, REWARDED_AD_STREAK_CONFIG.rewardsByStep.length - 1)
    ];

  const clearFeedback = useCallback(() => setFeedback(null), []);

  const claimDailyCheckIn = useCallback(async (): Promise<EconomyResult> => {
    if (busyRef.current) {
      return {
        ok: false,
        errorCode: 'DUPLICATE_REQUEST',
        errorMessage: 'Please wait for the current request to finish.',
      };
    }
    busyRef.current = true;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await services.economy.claimDailyCheckIn(today);
      let xpNote = '';
      if (res.ok) {
        const xpRes = await services.auth.awardXp(
          `daily_checkin:${today}`,
          XP_CONFIG.dailyCheckInXp,
          'Daily check-in bonus',
        );
        if (xpRes.ok) {
          xpNote = ` & +${xpRes.xpAwarded} EXP${xpRes.leveledUp ? ` (Level ${xpRes.newLevel}!)` : ''}`;
        }
      }
      if (mountedRef.current) {
        setFeedback(
          res.ok
            ? {
                kind: 'success',
                message: `Daily bonus claimed! +${ECONOMY_CONFIG.dailyCheckInReward} coins${xpNote}.`,
              }
            : { kind: 'error', message: res.errorMessage ?? 'Already claimed today.' },
        );
      }
      return res;
    } finally {
      busyRef.current = false;
    }
  }, []);

  /**
   * 3-ad rewarded streak flow:
   * - Watch up to 3 ads back-to-back with minimal 2s delay (+15c, +20c, +30c).
   * - Coins credited ONLY inside verified `onRewardedEarned` callback (`ad:<rewardId>`).
   * - Short 60s policy-safe cooldown starts after completing all 3 ads.
   */
  const watchRewardedAd = useCallback(async (): Promise<EconomyResult> => {
    if (busyRef.current || isAdLoading) {
      return {
        ok: false,
        errorCode: 'DUPLICATE_REQUEST',
        errorMessage: 'Rewarded ad is already in progress.',
      };
    }

    const currentMs = Date.now();
    setNowMs(currentMs);

    if (adCooldownUntilMs && currentMs < adCooldownUntilMs) {
      const wait = Math.ceil((adCooldownUntilMs - currentMs) / 1000);
      const msg = `3-ad streak complete! Next streak unlocks in ${wait}s.`;
      if (mountedRef.current) setFeedback({ kind: 'error', message: msg });
      return { ok: false, errorCode: 'DUPLICATE_REQUEST', errorMessage: msg };
    }

    if (adNextAllowedAtMs && currentMs < adNextAllowedAtMs) {
      const wait = Math.ceil((adNextAllowedAtMs - currentMs) / 1000);
      const msg = `Next ad ready in ${wait}s.`;
      if (mountedRef.current) setFeedback({ kind: 'error', message: msg });
      return { ok: false, errorCode: 'DUPLICATE_REQUEST', errorMessage: msg };
    }

    const rate = rateLimiter.check('rewarded_ad:local', RATE_LIMIT_POLICIES.rewardedAdClaim, currentMs);
    if (!rate.allowed) {
      const msg = `Cooldown active. Please wait ${Math.ceil(rate.retryAfterMs / 1000)}s before watching more ads.`;
      if (mountedRef.current) {
        setFeedback({ kind: 'error', message: msg });
      }
      return { ok: false, errorCode: 'DUPLICATE_REQUEST', errorMessage: msg };
    }

    const stepIndex = Math.min(adStreakCount, REWARDED_AD_STREAK_CONFIG.rewardsByStep.length - 1);
    const stepRewardCoins = REWARDED_AD_STREAK_CONFIG.rewardsByStep[stepIndex];

    busyRef.current = true;
    setIsAdLoading(true);
    setFeedback(null);
    try {
      // Check UMP consent before requesting personalized ads
      await services.ads.requestConsentIfRequired();

      let earnedRewardId: string | null = null;
      const adResult = await services.ads.showRewardedAd(stepRewardCoins, {
        onRewardedEarned: (rewardId) => {
          earnedRewardId = rewardId;
        },
      });

      if (adResult.status === 'no_ad' || adResult.status === 'error') {
        const msg = adResult.errorMessage ?? 'No ads found. Try again after some time.';
        if (mountedRef.current) {
          setFeedback({ kind: 'error', message: msg });
        }
        return { ok: false, errorCode: 'AD_NOT_VERIFIED', errorMessage: msg };
      }

      if (adResult.status !== 'rewarded' || !earnedRewardId || !adResult.rewardToken) {
        const msg = adResult.errorMessage ?? 'Ad not completed — watch the full ad to earn coins';
        if (mountedRef.current) {
          setFeedback({ kind: 'error', message: msg });
        }
        return { ok: false, errorCode: 'AD_NOT_VERIFIED', errorMessage: msg };
      }

      // Coins credited ONLY inside verified completion callback with idempotency key ad:<rewardId>
      const creditRes = await services.economy.creditRewardedAd(
        adResult.rewardCoins,
        `ad:${earnedRewardId}`,
      );

      if (creditRes.ok && mountedRef.current) {
        const nextCount = adStreakCount + 1;
        const finishedMs = Date.now();
        setNowMs(finishedMs);

        if (nextCount >= REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak) {
          setAdStreakCount(REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak);
          setAdCooldownUntilMs(finishedMs + REWARDED_AD_STREAK_CONFIG.cooldownSeconds * 1000);
          setAdNextAllowedAtMs(null);
          setFeedback({
            kind: 'success',
            message: `Streak 3/3 complete! +${adResult.rewardCoins} coins credited. Cooldown: ${REWARDED_AD_STREAK_CONFIG.cooldownSeconds}s.`,
          });
        } else {
          setAdStreakCount(nextCount);
          setAdNextAllowedAtMs(finishedMs + REWARDED_AD_STREAK_CONFIG.interAdDelaySeconds * 1000);
          setFeedback({
            kind: 'success',
            message: `Ad ${nextCount}/${REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak} verified! +${adResult.rewardCoins} coins credited.`,
          });
        }
      } else if (mountedRef.current) {
        setFeedback({
          kind: 'error',
          message: creditRes.errorMessage ?? 'Could not credit reward.',
        });
      }
      return creditRes;
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setIsAdLoading(false);
      }
    }
  }, [adCooldownUntilMs, adNextAllowedAtMs, adStreakCount, isAdLoading]);

  const purchaseCosmetic = useCallback(async (itemId: string): Promise<EconomyResult> => {
    if (busyRef.current) {
      return { ok: false, errorCode: 'DUPLICATE_REQUEST', errorMessage: 'Action in progress.' };
    }
    busyRef.current = true;
    try {
      const res = await services.economy.purchaseCosmetic(itemId);
      if (mountedRef.current) {
        setFeedback(
          res.ok
            ? { kind: 'success', message: 'Unlocked and equipped!' }
            : { kind: 'error', message: res.errorMessage ?? 'Purchase failed.' },
        );
      }
      return res;
    } finally {
      busyRef.current = false;
    }
  }, []);

  const equipCosmetic = useCallback(async (itemId: string): Promise<EconomyResult> => {
    const res = await services.economy.equipCosmetic(itemId);
    if (mountedRef.current) {
      setFeedback(
        res.ok
          ? { kind: 'success', message: 'Equipped!' }
          : { kind: 'error', message: res.errorMessage ?? 'Could not equip item.' },
      );
    }
    return res;
  }, []);

  const todayKey = new Date().toISOString().slice(0, 10);
  const isDailyClaimed = wallet.dailyCheckInClaimedDate === todayKey;

  const leaderboard: LeaderboardEntry[] = player
    ? services.economy.getLeaderboard({
        id: player.id,
        displayName: player.displayName,
        avatarId: wallet.equippedAvatarId,
        rank: player.rank,
        rankPoints: player.rankPoints,
      })
    : [];

  return {
    wallet,
    isDailyClaimed,
    isAdLoading,
    adStreakCount,
    adWaitSecondsLeft,
    isAdOnStreakCooldown,
    nextAdRewardCoins,
    feedback,
    clearFeedback,
    claimDailyCheckIn,
    watchRewardedAd,
    purchaseCosmetic,
    equipCosmetic,
    catalog: services.economy.getCatalog(),
    leaderboard,
  };
}
