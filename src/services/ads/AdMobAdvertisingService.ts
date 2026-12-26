import { AD_UNITS } from '@/constants';
import type { AdvertisingService, RewardedAdOutcomeHint } from '@/services/interfaces';
import { AD_MESSAGES } from '@/services/mock';
import type {
  AdConsentState,
  AdUnitConfig,
  InterstitialAdResult,
  RewardedAdResult,
} from '@/types';
import type { AdMobClientDriver } from './admobTypes';

/**
 * Production-ready Google AdMob + UMP Consent adapter.
 *
 * STRICT AD RULES:
 * - Reads `AD_UNITS` from `src/constants/adUnits.ts` (`__DEV__` uses official Google TEST IDs).
 * - Preloads rewarded ads after UMP consent and after every ad closes so watching is snappy.
 * - Fires `onRewardedEarned` ONLY on verified completion; returns `0` coins with exact
 *   user-facing errors on early cancel, no fill, or network/SDK errors.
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
  private isShowing = false;
  private preloadInFlight: Promise<void> | null = null;

  constructor(
    driver: AdMobClientDriver | null,
    fallback: AdvertisingService | null,
    strictProduction = false,
  ) {
    this.driver = driver;
    this.fallback = fallback;
    this.strictProduction = strictProduction;
  }

  getAdUnitConfig(): AdUnitConfig {
    return { ...AD_UNITS };
  }

  getConsentState(): AdConsentState {
    return { ...this.consentState };
  }

  async requestConsentIfRequired(): Promise<AdConsentState> {
    if (!this.driver) {
      if (this.strictProduction || !this.fallback) {
        this.consentState = {
          status: 'declined',
          canRequestPersonalizedAds: false,
        };
        return this.getConsentState();
      }
      this.consentState = await this.fallback.requestConsentIfRequired();
      return this.getConsentState();
    }
    try {
      this.consentState = await this.driver.requestUmpConsent();
    } catch {
      this.consentState = {
        status: 'declined',
        canRequestPersonalizedAds: false,
      };
    } finally {
      // Always preload rewarded ad after consent settles (non-personalized if consent declined/unavailable)
      void this.preloadRewardedAd();
    }
    return this.getConsentState();
  }

  async preloadRewardedAd(): Promise<void> {
    if (!this.driver?.preloadRewarded) return;
    if (this.preloadInFlight) return this.preloadInFlight;
    this.preloadInFlight = (async () => {
      try {
        await this.driver?.preloadRewarded?.({
          adUnitId: AD_UNITS.rewardedUnitId,
          nonPersonalizedOnly: !this.consentState.canRequestPersonalizedAds,
        });
      } catch {
        // Preload failure is surfaced verbatim when user taps Watch Ad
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
        return {
          status: 'error',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: 'Ads SDK is unavailable in this build. Please try again later.',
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

    this.isShowing = true;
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
        return {
          status: result.status,
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: result.errorMessage ?? AD_MESSAGES.noAdFound,
        };
      }

      if (result.status === 'dismissed' || !result.rewardId) {
        return {
          status: 'dismissed',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: result.errorMessage ?? AD_MESSAGES.earlyDismiss,
        };
      }

      options?.onRewardedEarned?.(result.rewardId, expectedCoins);
      return {
        status: 'rewarded',
        rewardCoins: expectedCoins,
        rewardToken: `ad:${result.rewardId}`,
        rewardId: result.rewardId,
      };
    } catch (err) {
      return {
        status: 'no_ad',
        rewardCoins: 0,
        rewardToken: null,
        rewardId: null,
        errorMessage: err instanceof Error ? err.message : AD_MESSAGES.noAdFound,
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
