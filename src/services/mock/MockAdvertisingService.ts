import { AD_UNITS } from '@/constants';
import type { AdvertisingService, RewardedAdOutcomeHint } from '@/services/interfaces';
import type {
  AdConsentState,
  AdUnitConfig,
  InterstitialAdResult,
  RewardedAdResult,
} from '@/types';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const AD_MESSAGES = {
  earlyDismiss: 'Ad not completed — watch the full ad to earn coins',
  noAdFound: 'No ad available right now. Please try again in a moment.',
} as const;

/**
 * Mock AdvertisingService enforcing:
 * - Automatic official Google TEST unit IDs when __DEV__ === true
 * - UMP consent hook before requesting personalized ads
 * - Verified completion callback (`onRewardedEarned`) required to award coins
 * - Early close -> 0 coins + exact retry message
 * - No ad found / error -> 0 coins + "No ads found. Try again after some time."
 */
export class MockAdvertisingService implements AdvertisingService {
  private isShowing = false;
  private consentState: AdConsentState = {
    status: 'not_required',
    canRequestPersonalizedAds: true,
  };
  private simulatedOutcome: RewardedAdOutcomeHint = 'rewarded';
  private readonly simulatedDelayMs: number;

  constructor(simulatedDelayMs = 600) {
    this.simulatedDelayMs = simulatedDelayMs;
  }

  getAdUnitConfig(): AdUnitConfig {
    return { ...AD_UNITS };
  }

  getConsentState(): AdConsentState {
    return { ...this.consentState };
  }

  /**
   * Production hook for Google User Messaging Platform (UMP) consent form.
   * Replace body with `AdsConsent.requestInfoUpdate()` + `AdsConsent.loadAndShowConsentFormIfRequired()`.
   */
  async requestConsentIfRequired(): Promise<AdConsentState> {
    this.consentState = {
      status: 'obtained',
      canRequestPersonalizedAds: true,
    };
    return this.getConsentState();
  }

  setSimulatedNextOutcome(outcome: RewardedAdOutcomeHint): void {
    this.simulatedOutcome = outcome;
  }

  async showRewardedAd(
    expectedCoins: number,
    options?: { onRewardedEarned?: (rewardId: string, coins: number) => void },
  ): Promise<RewardedAdResult> {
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
      await delay(this.simulatedDelayMs);
      const outcome = this.simulatedOutcome;
      this.simulatedOutcome = 'rewarded';

      if (outcome === 'no_ad') {
        return {
          status: 'no_ad',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: AD_MESSAGES.noAdFound,
        };
      }

      if (outcome === 'dismissed') {
        return {
          status: 'dismissed',
          rewardCoins: 0,
          rewardToken: null,
          rewardId: null,
          errorMessage: AD_MESSAGES.earlyDismiss,
        };
      }

      const rewardId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const rewardToken = `ad:${rewardId}`;
      // Trigger verified reward callback ONLY after full ad completes
      options?.onRewardedEarned?.(rewardId, expectedCoins);

      return {
        status: 'rewarded',
        rewardCoins: expectedCoins,
        rewardToken,
        rewardId,
      };
    } catch {
      return {
        status: 'error',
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
    if (this.isShowing) {
      return { status: 'skipped' };
    }
    this.isShowing = true;
    try {
      await delay(250);
      return { status: 'shown' };
    } finally {
      this.isShowing = false;
    }
  }
}
