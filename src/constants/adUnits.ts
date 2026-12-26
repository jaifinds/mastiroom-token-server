import { ENV_CONFIG } from '@/config';
import type { AdUnitConfig } from '@/types';

export const AD_MESSAGES = {
  earlyDismiss: 'Ad not completed — watch the full ad to earn coins',
  noAdFound: 'No ad available right now. Please try again in a moment.',
} as const;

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
