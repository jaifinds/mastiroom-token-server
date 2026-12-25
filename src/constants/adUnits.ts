import { ENV_CONFIG } from '@/config';
import type { AdUnitConfig } from '@/types';

/**
 * AdMob unit configuration resolved from src/config/env.ts.
 * SECURITY & POLICY: When __DEV__ === true, official Google TEST unit IDs are
 * automatically enforced so local development never triggers invalid-traffic flags.
 */
export const AD_UNITS: AdUnitConfig = {
  bannerUnitId: ENV_CONFIG.admob.bannerUnitId,
  interstitialUnitId: ENV_CONFIG.admob.interstitialUnitId,
  rewardedUnitId: ENV_CONFIG.admob.rewardedUnitId,
  isTestMode: ENV_CONFIG.admob.isTestMode,
};
