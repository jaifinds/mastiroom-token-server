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
 * - Reads `AD_UNITS` from `src/constants/adUnits.ts` (`__DEV__` auto-overrides to
 *   official Google TEST unit IDs so testing never triggers invalid-traffic flags).
 * - Checks UMP consent before requesting personalized ads.
 * - Fires `onRewardedEarned` ONLY on verified completion; returns `0` coins with exact
 *   messages on early cancel or load/network failure.
 * - Falls back cleanly to `fallback` (MockAdvertisingService) when unlinked.
 */
export class AdMobAdvertisingService implements AdvertisingService {
  private readonly driver: AdMobClientDriver | null;
  private readonly fallback: AdvertisingService;
  private consentState: AdConsentState = {
    status: 'unknown',
    canRequestPersonalizedAds: false,
  };
  private isShowing = false;

  constructor(driver: AdMobClientDriver | null, fallback: AdvertisingService) {
    this.driver = driver;
    this.fallback = fallback;
  }

  getAdUnitConfig(): AdUnitConfig {
    return { ...AD_UNITS };
  }

  getConsentState(): AdConsentState {
    return { ...this.consentState };
  }

  async requestConsentIfRequired(): Promise<AdConsentState> {
    if (!this.driver) {
      this.consentState = await this.fallback.requestConsentIfRequired();
      return this.getConsentState();
    }
    try {
      this.consentState = await this.driver.requestUmpConsent();
      return this.getConsentState();
    } catch {
      this.consentState = {
        status: 'declined',
        canRequestPersonalizedAds: false,
      };
      return this.getConsentState();
    }
  }

  setSimulatedNextOutcome(outcome: RewardedAdOutcomeHint): void {
    this.fallback.setSimulatedNextOutcome?.(outcome);
  }

  async showRewardedAd(
    expectedCoins: number,
    options?: { onRewardedEarned?: (rewardId: string, coins: number) => void },
  ): Promise<RewardedAdResult> {
    if (!this.driver) {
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
          status: 'no_ad',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: AD_MESSAGES.noAdFound,
        };
      }

      if (result.status === 'dismissed' || !result.rewardId) {
        return {
          status: 'dismissed',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: AD_MESSAGES.earlyDismiss,
        };
      }

      options?.onRewardedEarned?.(result.rewardId, expectedCoins);
      return {
        status: 'rewarded',
        rewardCoins: expectedCoins,
        rewardToken: `ad:${result.rewardId}`,
        rewardId: result.rewardId,
      };
    } catch {
      return {
        status: 'no_ad',
        rewardCoins: 0,
        rewardToken: null,
        rewardId: null,
        errorMessage: AD_MESSAGES.noAdFound,
      };
    } finally {
      this.isShowing = false;
    }
  }

  async showPostMatchInterstitial(): Promise<InterstitialAdResult> {
    if (!this.driver) {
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
