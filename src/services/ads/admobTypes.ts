import type { AdConsentState } from '@/types';

/**
 * Minimal typed driver contract for `react-native-google-mobile-ads` + UMP Consent.
 * Keeps native linking optional so Jest & Expo Go stay green.
 */
export interface AdMobRewardedShowResult {
  status: 'rewarded' | 'dismissed' | 'no_ad' | 'error';
  rewardId?: string;
  errorMessage?: string;
}

export interface AdMobClientDriver {
  isInitialized?(): boolean;
  getLastError?(): string | null;
  requestUmpConsent(): Promise<AdConsentState>;
  preloadRewarded?(options: {
    adUnitId: string;
    nonPersonalizedOnly: boolean;
  }): Promise<boolean>;
  showRewarded(options: {
    adUnitId: string;
    nonPersonalizedOnly: boolean;
  }): Promise<AdMobRewardedShowResult>;
  showInterstitial(options: {
    adUnitId: string;
    nonPersonalizedOnly: boolean;
  }): Promise<'shown' | 'skipped' | 'error'>;
}
