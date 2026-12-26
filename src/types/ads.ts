export type ConsentStatus = 'unknown' | 'not_required' | 'required' | 'obtained' | 'declined';

export interface AdUnitConfig {
  bannerUnitId: string;
  interstitialUnitId: string;
  rewardedUnitId: string;
  isTestMode: boolean;
}

export interface RewardedAdResult {
  status: 'rewarded' | 'dismissed' | 'no_ad' | 'error';
  rewardCoins: number;
  rewardToken: string | null;
  rewardId: string | null;
  errorMessage?: string;
}

export interface InterstitialAdResult {
  status: 'shown' | 'skipped' | 'error';
  errorMessage?: string;
}

export interface AdConsentState {
  status: ConsentStatus;
  canRequestPersonalizedAds: boolean;
}

export interface AdDiagnosticsSnapshot {
  sdkInitialized: boolean;
  consentStatus: ConsentStatus;
  usingNonPersonalizedFallback: boolean;
  rewardedState: 'idle' | 'loading' | 'ready' | 'showing' | 'error';
  rewardedLastError: string | null;
  bannerState: 'idle' | 'loaded' | 'error';
  bannerLastError: string | null;
  lastAttemptAt: number | null;
  androidAppId: string;
  bannerUnitId: string;
  rewardedUnitId: string;
}
