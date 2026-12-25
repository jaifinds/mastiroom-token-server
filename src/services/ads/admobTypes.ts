import type { AdConsentState } from '@/types';

/**
 * Minimal typed driver contract for `react-native-google-mobile-ads` + UMP Consent.
 * Keeps native linking optional so Jest & Expo Go stay green.
 */
export interface AdMobRewardedShowResult {
  status: 'rewarded' | 'dismissed' | 'no_ad' | 'error';
  rewardId?: string;
}

export interface AdMobClientDriver {
  requestUmpConsent(): Promise<AdConsentState>;
  showRewarded(options: {
    adUnitId: string;
    nonPersonalizedOnly: boolean;
  }): Promise<AdMobRewardedShowResult>;
  showInterstitial(options: {
    adUnitId: string;
    nonPersonalizedOnly: boolean;
  }): Promise<'shown' | 'skipped' | 'error'>;
}
