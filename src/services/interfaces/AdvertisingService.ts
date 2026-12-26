import type {
  AdConsentState,
  AdDiagnosticsSnapshot,
  AdUnitConfig,
  InterstitialAdResult,
  RewardedAdResult,
} from '@/types';

export type RewardedAdOutcomeHint = 'rewarded' | 'dismissed' | 'no_ad';

/**
 * Advertising contract (Mock + official Google AdMob test unit IDs in __DEV__).
 * Includes UMP consent status hook before loading personalized ads.
 */
export interface AdvertisingService {
  getAdUnitConfig(): AdUnitConfig;
  getConsentState(): AdConsentState;
  getDiagnostics?(): AdDiagnosticsSnapshot;
  reportBannerStatus?(status: 'loaded' | 'error', error?: string): void;
  requestConsentIfRequired(): Promise<AdConsentState>;
  preloadRewardedAd?(): Promise<void>;
  showRewardedAd(
    expectedCoins: number,
    options?: { onRewardedEarned?: (rewardId: string, coins: number) => void },
  ): Promise<RewardedAdResult>;
  showPostMatchInterstitial(): Promise<InterstitialAdResult>;
  setSimulatedNextOutcome?(outcome: RewardedAdOutcomeHint): void;
}
