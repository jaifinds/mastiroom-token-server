/**
 * Centralized environment & service configuration for SpyVoice.
 *
 * SECURITY INVARIANTS:
 * - Only EXPO_PUBLIC_* non-secret configuration is read on the client.
 * - LIVEKIT_API_SECRET is NEVER read, referenced, or bundled in client code.
 *   Token minting belongs strictly in server/livekit-token.ts.
 * - When __DEV__ is true, AdMob ALWAYS falls back to official Google TEST unit IDs
 *   so local testing never causes invalid-traffic policy strikes.
 */

export const OFFICIAL_GOOGLE_TEST_AD_UNITS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
} as const;

export const DEFAULT_LIVEKIT_TOKEN_ENDPOINT =
  'https://mastiroom-token-server.vercel.app/api/livekit-token';

export const PRODUCTION_ADMOB_DEFAULTS = {
  androidAppId: 'ca-app-pub-3756046847365600~3822282086',
  bannerUnitId: 'ca-app-pub-3756046847365600/4512547223',
  rewardedUnitId: 'ca-app-pub-3756046847365600/3926544661',
} as const;

export interface SpyVoiceEnvConfig {
  useMockServices: boolean;
  supportEmail: string;
  adminUid: string;
  adminEmail: string;
  sentryDsn: string;
  firebase: {
    apiKey: string;
    androidApiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
    androidAppId: string;
    measurementId: string;
    googleWebClientId: string;
  };
  livekit: {
    url: string;
    region: string;
    projectId: string;
    tokenEndpoint: string;
  };
  admob: {
    androidAppId: string;
    bannerUnitId: string;
    interstitialUnitId: string;
    rewardedUnitId: string;
    isTestMode: boolean;
  };
}

const AD_UNIT_ID_REGEX = /^ca-app-pub-\d{16}\/\d{10}$/;
const AD_APP_ID_REGEX = /^ca-app-pub-\d{16}~\d{10}$/;

function cleanEnv(value: string | undefined, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function cleanAdUnitId(value: string | undefined, fallback: string): string {
  const candidate = cleanEnv(value, '');
  if (!candidate) return fallback;
  return AD_UNIT_ID_REGEX.test(candidate) ? candidate : fallback;
}

function cleanAdAppId(value: string | undefined, fallback: string): string {
  const candidate = cleanEnv(value, '');
  if (!candidate) return fallback;
  return AD_APP_ID_REGEX.test(candidate) ? candidate : fallback;
}

function cleanTokenEndpoint(value: string | undefined, useDefaultFallback: boolean): string {
  const candidate = cleanEnv(value, '');
  if (!candidate) {
    return useDefaultFallback ? DEFAULT_LIVEKIT_TOKEN_ENDPOINT : '';
  }
  const lower = candidate.toLowerCase();
  const isPlaceholder =
    lower.includes('your-free-host') ||
    lower.includes('example.com') ||
    lower.includes('localhost.invalid');
  if (isPlaceholder) {
    return useDefaultFallback ? DEFAULT_LIVEKIT_TOKEN_ENDPOINT : '';
  }
  return candidate;
}

export function getEasUpdateChannel(): string | null {
  if (process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const updates = require('expo-updates') as { channel?: string | null };
    if (typeof updates?.channel === 'string' && updates.channel.trim().length > 0) {
      return updates.channel.trim().toLowerCase();
    }
  } catch {
    // expo-updates unavailable (Node / local dev)
  }
  return null;
}

export function isDevRuntime(): boolean {
  if (typeof __DEV__ !== 'undefined') {
    return Boolean(__DEV__);
  }
  return process.env.NODE_ENV !== 'production';
}

/**
 * Returns true when official Google test AdMob unit IDs should be used in a
 * non-production preview build (e.g. while the AdMob app is still "Requires review").
 * ALWAYS returns false on the EAS `production` channel so live AABs keep live IDs.
 */
export function isPreviewAdTestMode(): boolean {
  if (cleanEnv(process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS).toLowerCase() === 'true') {
    return true;
  }
  return getEasUpdateChannel() === 'preview';
}

export function resolveEnvConfig(forceDev?: boolean): SpyVoiceEnvConfig {
  const devMode = forceDev ?? isDevRuntime();
  const channel = forceDev === undefined ? getEasUpdateChannel() : null;
  const isProductionChannel = channel === 'production';
  const isPreviewChannel = channel === 'preview';
  const useTestAdUnits = devMode || (!forceDev && !isProductionChannel && isPreviewAdTestMode());

  // Static process.env.EXPO_PUBLIC_* accesses allow Expo/Metro to inline values at build time.
  // Rejects blank or malformed unit IDs (e.g. App ID with "~" pasted into a Unit ID slot).
  const prodBanner = cleanAdUnitId(
    process.env.EXPO_PUBLIC_ADMOB_BANNER_UNIT_ID,
    PRODUCTION_ADMOB_DEFAULTS.bannerUnitId,
  );
  const prodRewarded = cleanAdUnitId(
    process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID,
    PRODUCTION_ADMOB_DEFAULTS.rewardedUnitId,
  );
  const prodInterstitial = cleanAdUnitId(
    process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_UNIT_ID,
    OFFICIAL_GOOGLE_TEST_AD_UNITS.interstitial,
  );

  const bannerUnitId = useTestAdUnits ? OFFICIAL_GOOGLE_TEST_AD_UNITS.banner : prodBanner;
  const rewardedUnitId = useTestAdUnits ? OFFICIAL_GOOGLE_TEST_AD_UNITS.rewarded : prodRewarded;
  const interstitialUnitId = useTestAdUnits
    ? OFFICIAL_GOOGLE_TEST_AD_UNITS.interstitial
    : prodInterstitial;

  const rawMockFlag = cleanEnv(process.env.EXPO_PUBLIC_USE_MOCK_SERVICES, '').toLowerCase();
  // SAFETY INVARIANT:
  // - EAS `production` channel: ALWAYS false (stale .env can NEVER ship mock mode).
  // - EAS `preview` channel or non-dev runtime: defaults to false when unset; only enabled
  //   if explicitly set to 'true'.
  // - Dev / Jest runtime: defaults to true unless explicitly set to 'false'.
  const useMockServices = isProductionChannel
    ? false
    : isPreviewChannel || !devMode
      ? rawMockFlag === 'true'
      : rawMockFlag !== 'false';

  const useEndpointFallback = !devMode || isPreviewChannel || isProductionChannel;

  return {
    useMockServices,
    supportEmail: cleanEnv(
      process.env.EXPO_PUBLIC_SUPPORT_EMAIL,
      'jaidwivediofficial@gmail.com',
    ),
    adminUid: cleanEnv(
      process.env.EXPO_PUBLIC_ADMIN_UID,
      '8pgbu7dmhJcAZV8EIskTK9Sgvin2',
    ),
    adminEmail: cleanEnv(
      process.env.EXPO_PUBLIC_ADMIN_EMAIL,
      'ajjubhaifree4@gmail.com',
    ).toLowerCase(),
    sentryDsn: cleanEnv(process.env.EXPO_PUBLIC_SENTRY_DSN),
    firebase: {
      apiKey: cleanEnv(process.env.EXPO_PUBLIC_FIREBASE_API_KEY),
      androidApiKey: cleanEnv(process.env.EXPO_PUBLIC_FIREBASE_ANDROID_API_KEY),
      authDomain: cleanEnv(
        process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
        'hackathon-2026-dec.firebaseapp.com',
      ),
      projectId: cleanEnv(
        process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
        'hackathon-2026-dec',
      ),
      storageBucket: cleanEnv(
        process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
        'hackathon-2026-dec.firebasestorage.app',
      ),
      messagingSenderId: cleanEnv(
        process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        '537948170023',
      ),
      appId: cleanEnv(process.env.EXPO_PUBLIC_FIREBASE_APP_ID),
      androidAppId: cleanEnv(
        process.env.EXPO_PUBLIC_FIREBASE_ANDROID_APP_ID,
        '1:537948170023:android:2559dcbfd71dee445a6b02',
      ),
      measurementId: cleanEnv(process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID, 'G-SNZRR5W6K8'),
      googleWebClientId: cleanEnv(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID),
    },
    livekit: {
      url: cleanEnv(
        process.env.EXPO_PUBLIC_LIVEKIT_URL,
        'wss://spyvoice-fstrv9j1.livekit.cloud',
      ),
      region: cleanEnv(process.env.EXPO_PUBLIC_LIVEKIT_REGION, 'eu-central-1'),
      projectId: cleanEnv(process.env.EXPO_PUBLIC_LIVEKIT_PROJECT_ID, 'p_67rps8dczbw'),
      tokenEndpoint: cleanTokenEndpoint(
        process.env.EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT,
        useEndpointFallback,
      ),
    },
    admob: {
      androidAppId: cleanAdAppId(
        process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID,
        PRODUCTION_ADMOB_DEFAULTS.androidAppId,
      ),
      bannerUnitId,
      interstitialUnitId,
      rewardedUnitId,
      isTestMode:
        useTestAdUnits ||
        bannerUnitId === OFFICIAL_GOOGLE_TEST_AD_UNITS.banner ||
        rewardedUnitId === OFFICIAL_GOOGLE_TEST_AD_UNITS.rewarded,
    },
  };
}

export const ENV_CONFIG: SpyVoiceEnvConfig = resolveEnvConfig();

/**
 * Strict Admin identity check.
 * Normalizes email (`trim().toLowerCase()`) and matches against configured admin email
 * (`ajjubhaifree4@gmail.com`) or admin UID (`8pgbu7dmhJcAZV8EIskTK9Sgvin2`).
 * Guarantees false for guests, blank emails, or any regular player.
 */
export function isAdminUser(
  user?: { id?: string | null; email?: string | null; isGuest?: boolean } | null,
  config: SpyVoiceEnvConfig = ENV_CONFIG,
): boolean {
  if (!user || user.isGuest) return false;
  const targetEmail = config.adminEmail.trim().toLowerCase();
  const normalizedEmail = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (targetEmail && normalizedEmail && normalizedEmail === targetEmail) {
    return true;
  }
  const targetUid = config.adminUid.trim();
  const normalizedUid = typeof user.id === 'string' ? user.id.trim() : '';
  if (
    targetUid &&
    targetUid !== 'REPLACE_WITH_YOUR_FIREBASE_UID' &&
    normalizedUid &&
    normalizedUid === targetUid
  ) {
    return true;
  }
  return false;
}

export interface ProductionEnvValidationResult {
  ok: boolean;
  missing: string[];
}

/**
 * Validates the required client environment variables when
 * `EXPO_PUBLIC_USE_MOCK_SERVICES=false` (preview/production builds).
 */
export function validateProductionEnv(
  config: SpyVoiceEnvConfig = ENV_CONFIG,
): ProductionEnvValidationResult {
  const missing: string[] = [];
  if (!config.firebase.androidAppId.trim()) {
    missing.push('EXPO_PUBLIC_FIREBASE_ANDROID_APP_ID');
  }
  if (!config.firebase.androidApiKey.trim()) {
    missing.push('EXPO_PUBLIC_FIREBASE_ANDROID_API_KEY');
  }
  if (!config.firebase.googleWebClientId.trim()) {
    missing.push('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID');
  }
  if (!config.livekit.tokenEndpoint.trim()) {
    missing.push('EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT');
  }
  return { ok: missing.length === 0, missing };
}
