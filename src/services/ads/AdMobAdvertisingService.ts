import { ENV_CONFIG } from '@/config';
import { AD_MESSAGES, AD_UNITS } from '@/constants';
import type { AdvertisingService, RewardedAdOutcomeHint } from '@/services/interfaces';
import type {
  AdConsentState,
  AdDiagnosticsSnapshot,
  AdUnitConfig,
  InterstitialAdResult,
  RewardedAdResult,
} from '@/types';
import type { AdMobClientDriver } from './admobTypes';

const BACKOFF_DELAYS_MS = [2_000, 6_000, 18_000] as const;

/**
 * Production-ready Google AdMob + UMP Consent adapter.
 *
 * STRICT AD RULES:
 * - Reads `AD_UNITS` from `src/constants/adUnits.ts` (`__DEV__` uses official Google TEST IDs).
 * - Non-blocking UMP consent: in India/non-EEA (NOT_REQUIRED, UNKNOWN, or unavailable),
 *   Mobile Ads STILL initializes and gracefully falls back to `requestNonPersonalizedAdsOnly: true`.
 * - Preloads rewarded ads with exponential backoff (2s, 6s, 18s), on foreground resume,
 *   and after every ad closes.
 * - Fires `onRewardedEarned` ONLY on verified completion; returns `0` coins with calm
 *   user-facing copy on early cancel, no fill, or network/SDK errors.
 * - Exposes live diagnostics for the Admin Health panel (`getDiagnostics`, `reportBannerStatus`).
 * - When `strictProduction` is true, NEVER falls back to MockAdvertisingService.
 */
export class AdMobAdvertisingService implements AdvertisingService {
  private readonly driver: AdMobClientDriver | null;
  private readonly fallback: AdvertisingService | null;
  private readonly strictProduction: boolean;
  private consentState: AdConsentState = {
    status: 'unknown',
    canRequestPersonalizedAds: false,
  };
  private sdkInitialized = false;
  private rewardedState: AdDiagnosticsSnapshot['rewardedState'] = 'idle';
  private rewardedLastError: string | null = null;
  private bannerState: AdDiagnosticsSnapshot['bannerState'] = 'idle';
  private bannerLastError: string | null = null;
  private lastAttemptAt: number | null = null;
  private isShowing = false;
  private preloadInFlight: Promise<void> | null = null;
  private retryAttempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    driver: AdMobClientDriver | null,
    fallback: AdvertisingService | null,
    strictProduction = false,
  ) {
    this.driver = driver;
    this.fallback = fallback;
    this.strictProduction = strictProduction;
  }

  private clearRetryTimer(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private scheduleBackoffRetry(): void {
    if (process.env.NODE_ENV === 'test' || !this.driver?.preloadRewarded) return;
    if (this.retryAttempt >= BACKOFF_DELAYS_MS.length) return;
    const delayMs = BACKOFF_DELAYS_MS[this.retryAttempt];
    this.retryAttempt += 1;
    this.clearRetryTimer();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.preloadRewardedAd();
    }, delayMs);
  }

  getAdUnitConfig(): AdUnitConfig {
    return { ...AD_UNITS };
  }

  getConsentState(): AdConsentState {
    return { ...this.consentState };
  }

  getDiagnostics(): AdDiagnosticsSnapshot {
    return {
      sdkInitialized: this.sdkInitialized || Boolean(this.driver?.isInitialized?.()),
      consentStatus: this.consentState.status,
      usingNonPersonalizedFallback: !this.consentState.canRequestPersonalizedAds,
      rewardedState: this.rewardedState,
      rewardedLastError: this.rewardedLastError ?? this.driver?.getLastError?.() ?? null,
      bannerState: this.bannerState,
      bannerLastError: this.bannerLastError,
      lastAttemptAt: this.lastAttemptAt,
      androidAppId: ENV_CONFIG.admob.androidAppId,
      bannerUnitId: AD_UNITS.bannerUnitId,
      rewardedUnitId: AD_UNITS.rewardedUnitId,
    };
  }

  reportBannerStatus(status: 'loaded' | 'error', error?: string): void {
    this.bannerState = status;
    this.bannerLastError = status === 'error' ? (error?.slice(0, 120) || 'Banner load failed') : null;
  }

  async requestConsentIfRequired(): Promise<AdConsentState> {
    if (!this.driver) {
      if (this.strictProduction || !this.fallback) {
        this.consentState = {
          status: 'not_required',
          canRequestPersonalizedAds: false,
        };
        this.rewardedState = 'error';
        this.rewardedLastError = 'AdMob native driver is unavailable in this build.';
        this.lastAttemptAt = Date.now();
        return this.getConsentState();
      }
      this.consentState = await this.fallback.requestConsentIfRequired();
      return this.getConsentState();
    }
    try {
      const next = await this.driver.requestUmpConsent();
      this.consentState = next;
      this.sdkInitialized = true;
    } catch {
      // Non-blocking fallback for India / non-EEA regions or offline UMP check
      this.consentState = {
        status: 'not_required',
        canRequestPersonalizedAds: false,
      };
    } finally {
      // Always preload rewarded ad (non-personalized fallback if personalized consent is off)
      void this.preloadRewardedAd();
    }
    return this.getConsentState();
  }

  async preloadRewardedAd(): Promise<void> {
    if (!this.driver) {
      if (this.strictProduction) {
        this.lastAttemptAt = Date.now();
        this.rewardedState = 'error';
        this.rewardedLastError = 'AdMob native driver is unavailable in this build.';
      }
      return;
    }
    if (!this.driver.preloadRewarded) return;
    if (this.preloadInFlight) return this.preloadInFlight;

    this.clearRetryTimer();
    this.lastAttemptAt = Date.now();
    this.rewardedState = 'loading';

    this.preloadInFlight = (async () => {
      try {
        const ok = await this.driver!.preloadRewarded!({
          adUnitId: AD_UNITS.rewardedUnitId,
          nonPersonalizedOnly: !this.consentState.canRequestPersonalizedAds,
        });
        if (this.driver?.isInitialized?.()) {
          this.sdkInitialized = true;
        }
        if (ok) {
          this.sdkInitialized = true;
          this.rewardedState = 'ready';
          this.rewardedLastError = null;
          this.retryAttempt = 0;
        } else {
          this.rewardedState = 'error';
          this.rewardedLastError =
            this.driver?.getLastError?.() || 'No ad available right now. Please try again in a moment.';
          console.warn('[MastiRoom AdMob Rewarded] Preload failed', {
            adUnitId: AD_UNITS.rewardedUnitId,
            nonPersonalizedOnly: !this.consentState.canRequestPersonalizedAds,
            error: this.rewardedLastError,
          });
          this.scheduleBackoffRetry();
        }
      } catch (err) {
        this.rewardedState = 'error';
        this.rewardedLastError =
          err instanceof Error ? err.message : 'Unable to load an ad right now.';
        console.warn('[MastiRoom AdMob Rewarded] Preload exception', {
          adUnitId: AD_UNITS.rewardedUnitId,
          error: this.rewardedLastError,
        });
        this.scheduleBackoffRetry();
      } finally {
        this.preloadInFlight = null;
      }
    })();
    return this.preloadInFlight;
  }

  setSimulatedNextOutcome(outcome: RewardedAdOutcomeHint): void {
    this.fallback?.setSimulatedNextOutcome?.(outcome);
  }

  async showRewardedAd(
    expectedCoins: number,
    options?: { onRewardedEarned?: (rewardId: string, coins: number) => void },
  ): Promise<RewardedAdResult> {
    if (!this.driver) {
      if (this.strictProduction || !this.fallback) {
        this.rewardedState = 'error';
        this.rewardedLastError = 'Ads SDK unavailable in this build';
        return {
          status: 'error',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: 'Ads are temporarily unavailable right now. Please try again later.',
        };
      }
      return this.fallback.showRewardedAd(expectedCoins, options);
    }
    if (this.isShowing) {
      return {
        status: 'error',
        rewardCoins: 0,
        rewardToken: null,
        rewardId: null,
        errorMessage: 'An ad is already loading. Please wait.',
      };
    }

    this.clearRetryTimer();
    this.retryAttempt = 0;
    this.isShowing = true;
    this.lastAttemptAt = Date.now();
    this.rewardedState = 'showing';
    try {
      const consent =
        this.consentState.status === 'unknown'
          ? await this.requestConsentIfRequired()
          : this.consentState;

      const result = await this.driver.showRewarded({
        adUnitId: AD_UNITS.rewardedUnitId,
        nonPersonalizedOnly: !consent.canRequestPersonalizedAds,
      });

      if (result.status === 'no_ad' || result.status === 'error') {
        this.rewardedState = 'error';
        this.rewardedLastError = result.errorMessage ?? AD_MESSAGES.noAdFound;
        console.warn('[MastiRoom AdMob Rewarded] Show failed', {
          status: result.status,
          adUnitId: AD_UNITS.rewardedUnitId,
          errorMessage: this.rewardedLastError,
        });
        return {
          status: result.status,
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: result.errorMessage ?? AD_MESSAGES.noAdFound,
        };
      }

      if (result.status === 'dismissed' || !result.rewardId) {
        this.rewardedState = 'idle';
        this.rewardedLastError = null;
        return {
          status: 'dismissed',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: result.errorMessage ?? AD_MESSAGES.earlyDismiss,
        };
      }

      this.rewardedState = 'idle';
      this.rewardedLastError = null;
      options?.onRewardedEarned?.(result.rewardId, expectedCoins);
      return {
        status: 'rewarded',
        rewardCoins: expectedCoins,
        rewardToken: `ad:${result.rewardId}`,
        rewardId: result.rewardId,
      };
    } catch (err) {
      this.rewardedState = 'error';
      const msg = err instanceof Error ? err.message : AD_MESSAGES.noAdFound;
      this.rewardedLastError = msg;
      return {
        status: 'no_ad',
        rewardCoins: 0,
        rewardToken: null,
        rewardId: null,
        errorMessage: msg,
      };
    } finally {
      this.isShowing = false;
      void this.preloadRewardedAd();
    }
  }

  async showPostMatchInterstitial(): Promise<InterstitialAdResult> {
    if (!this.driver) {
      if (this.strictProduction || !this.fallback) {
        return { status: 'skipped' };
      }
      return this.fallback.showPostMatchInterstitial();
    }
    if (this.isShowing) {
      return { status: 'skipped' };
    }
    this.isShowing = true;
    try {
      const status = await this.driver.showInterstitial({
        adUnitId: AD_UNITS.interstitialUnitId,
        nonPersonalizedOnly: !this.consentState.canRequestPersonalizedAds,
      });
      return { status };
    } catch {
      return { status: 'error' };
    } finally {
      this.isShowing = false;
    }
  }
}
