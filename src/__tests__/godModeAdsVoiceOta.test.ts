import { OFFICIAL_GOOGLE_TEST_AD_UNITS, PRODUCTION_ADMOB_DEFAULTS, resolveEnvConfig } from '@/config';
import {
  formatOtaProgressPercent,
  getOtaBannerMode,
  shouldRunOtaCheck,
} from '@/config/otaGuard';
import { AdMobAdvertisingService, type AdMobClientDriver } from '@/services/ads';
import {
  FirebaseAuthenticationService,
  FirebaseCoinEconomyService,
  type FirebaseClientBundle,
} from '@/services/firebase';
import { LiveKitVoiceRoomService, type LiveKitClientDriver } from '@/services/livekit';
import {
  MockAuthenticationService,
  MockCoinEconomyService,
  MockVoiceRoomService,
} from '@/services/mock';

function createMemoryFirebase(): {
  bundle: FirebaseClientBundle;
  store: Map<string, Record<string, unknown>>;
} {
  const store = new Map<string, Record<string, unknown>>();
  const user = {
    uid: '8pgbu7dmhJcAZV8EIskTK9Sgvin2',
    isAnonymous: false,
    email: 'ajjubhaifree4@gmail.com',
    phoneNumber: null,
    displayName: 'Admin',
  };
  const bundle: FirebaseClientBundle = {
    auth: {
      getCurrentUser: () => user,
      signInAnonymously: async () => user,
      signInWithGoogleIdToken: async () => user,
      getIdToken: async () => 'test-id-token',
      deleteCurrentUser: async () => undefined,
      signOut: async () => undefined,
    },
    firestore: {
      getDoc: async <T extends Record<string, unknown>>(path: string) =>
        (store.get(path) as T | undefined) ?? null,
      setDoc: async (path, data, merge) => {
        const prev = merge ? store.get(path) ?? {} : {};
        store.set(path, { ...prev, ...data });
      },
      deleteDoc: async (path) => {
        store.delete(path);
      },
      queryCollection: async () => [],
      onDocSnapshot: () => () => undefined,
    },
  };
  return { bundle, store };
}

describe('Admin God Mode Overrides (Mock + Firebase)', () => {
  it('strictly rejects non-admin overrides in Mock services', async () => {
    const auth = new MockAuthenticationService();
    await auth.signInGuest('Tester');
    const econ = new MockCoinEconomyService();

    const deniedEcon = await econ.adminSetBalance(999999, false);
    expect(deniedEcon.ok).toBe(false);
    expect(deniedEcon.errorCode).toBe('UNAUTHORIZED_ADMIN');
    expect(econ.getWallet().balance).not.toBe(999999);

    const deniedAuth = await auth.adminOverrideProfile({ level: 100, rank: 'Legend' }, false);
    expect(deniedAuth.ok).toBe(false);
    expect(auth.getCurrentPlayer()?.rank).not.toBe('Legend');
  });

  it('allows verified admin to override coins, level, xp, rank, wins, and matchesPlayed in both Mock and Firebase', async () => {
    const mockAuth = new MockAuthenticationService();
    await mockAuth.signInGuest('Admin');
    const mockEcon = new MockCoinEconomyService();

    const okEcon = await mockEcon.adminSetBalance(999999, true, 'Set 999,999');
    expect(okEcon.ok).toBe(true);
    expect(mockEcon.getWallet().balance).toBe(999999);
    expect(mockEcon.getWallet().transactions[0].kind).toBe('admin_override');

    const okAuth = await mockAuth.adminOverrideProfile(
      { level: 100, xp: 250000, rank: 'Legend', rankPoints: 10000, wins: 50, matchesPlayed: 60 },
      true,
    );
    expect(okAuth.ok).toBe(true);
    expect(okAuth.profile?.level).toBe(100);
    expect(okAuth.profile?.rank).toBe('Legend');
    expect(okAuth.profile?.wins).toBe(50);
    expect(typeof okAuth.profile?.lastAdminOverrideAt).toBe('number');

    // Firebase persistence writes BOTH public_profiles and users_private
    const { bundle, store } = createMemoryFirebase();
    const fbAuth = new FirebaseAuthenticationService(
      bundle,
      new MockAuthenticationService(),
      async () => 'id-tok',
      true,
    );
    const fbEcon = new FirebaseCoinEconomyService(bundle.firestore);
    const signed = await fbAuth.signInWithGoogle();
    await fbEcon.hydrateForUser(signed.id);

    const fbEconDenied = await fbEcon.adminSetBalance(50000, false);
    expect(fbEconDenied.ok).toBe(false);

    const fbEconOk = await fbEcon.adminSetBalance(10000, true, 'Boost');
    expect(fbEconOk.ok).toBe(true);
    const privDoc = store.get(`users_private/${signed.id}`)!;
    expect((privDoc.wallet as { balance: number }).balance).toBe(10000);

    const fbAuthOk = await fbAuth.adminOverrideProfile(
      { level: 88, xp: 150000, rank: 'Diamond', rankPoints: 4200, wins: 30, matchesPlayed: 45 },
      true,
    );
    expect(fbAuthOk.ok).toBe(true);
    const pubDoc = store.get(`public_profiles/${signed.id}`)!;
    const privAfter = store.get(`users_private/${signed.id}`)!;
    expect(pubDoc.rank).toBe('Diamond');
    expect(pubDoc.level).toBe(88);
    expect(pubDoc.wins).toBe(30);
    expect(typeof privAfter.lastAdminOverrideAt).toBe('number');
  });
});

describe('AdMob Non-Blocking UMP Fallback & Diagnostics', () => {
  it('still preloads non-personalized ads when UMP returns NOT_REQUIRED or throws', async () => {
    const preloadCalls: Array<{ adUnitId: string; nonPersonalizedOnly: boolean }> = [];
    let shouldThrow = true;

    const driver: AdMobClientDriver = {
      isInitialized: () => true,
      getLastError: () => null,
      requestUmpConsent: async () => {
        if (shouldThrow) {
          throw new Error('UMP not configured for region');
        }
        return { status: 'not_required', canRequestPersonalizedAds: false };
      },
      preloadRewarded: async (opts) => {
        preloadCalls.push(opts);
        return true;
      },
      showRewarded: async () => ({ status: 'no_ad' }),
      showInterstitial: async () => 'skipped',
    };

    const adSvc = new AdMobAdvertisingService(driver, null, true);
    const consentAfterThrow = await adSvc.requestConsentIfRequired();
    expect(consentAfterThrow.status).toBe('not_required');
    expect(consentAfterThrow.canRequestPersonalizedAds).toBe(false);
    // Allow microtask preload to settle
    await new Promise((r) => setTimeout(r, 0));
    expect(preloadCalls.length).toBe(1);
    expect(preloadCalls[0].nonPersonalizedOnly).toBe(true);

    let diag = adSvc.getDiagnostics();
    expect(diag.sdkInitialized).toBe(true);
    expect(diag.usingNonPersonalizedFallback).toBe(true);
    expect(diag.rewardedState).toBe('ready');

    shouldThrow = false;
    await adSvc.requestConsentIfRequired();
    await new Promise((r) => setTimeout(r, 0));
    expect(preloadCalls.length).toBe(2);
    expect(preloadCalls[1].nonPersonalizedOnly).toBe(true);

    adSvc.reportBannerStatus('loaded');
    diag = adSvc.getDiagnostics();
    expect(diag.bannerState).toBe('loaded');
    expect(diag.bannerLastError).toBeNull();

    adSvc.reportBannerStatus('error', 'no-fill');
    diag = adSvc.getDiagnostics();
    expect(diag.bannerState).toBe('error');
    expect(diag.bannerLastError).toBe('no-fill');
  });
});

describe('Voice Idle vs Error State Distinction', () => {
  it('starts in idle and returns to idle after disconnect (never falsely error)', async () => {
    const mockVoice = new MockVoiceRoomService();
    expect(mockVoice.getState().connectionState).toBe('idle');
    await mockVoice.connect('ROOM12', 'u1', ['u1']);
    expect(mockVoice.getState().connectionState).toBe('connected');
    await mockVoice.disconnect();
    expect(mockVoice.getState().connectionState).toBe('idle');

    const lkDriver: LiveKitClientDriver = {
      requestMicrophonePermission: async () => 'granted',
      connectAudioRoom: async () => undefined,
      setMicrophoneEnabled: async () => undefined,
      setSpeakerOutputEnabled: async () => undefined,
      disconnect: async () => undefined,
    };
    const lkVoice = new LiveKitVoiceRoomService({
      driver: lkDriver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: '',
      strictProduction: true,
    });
    expect(lkVoice.getState().connectionState).toBe('idle');
    const errState = await lkVoice.connect('ROOM12', 'u1', ['u1']);
    expect(errState.connectionState).toBe('error');
    await lkVoice.disconnect();
    expect(lkVoice.getState().connectionState).toBe('idle');
  });
});

describe('Expo EAS OTA Update Guard & Non-Blocking Banner Helpers', () => {
  it('safely skips OTA checks in dev, disabled builds, and Jest test runtime', () => {
    expect(shouldRunOtaCheck(true, true)).toBe(false);
    expect(shouldRunOtaCheck(false, false)).toBe(false);
    // NODE_ENV is 'test' in Jest so shouldRunOtaCheck always returns false here
    expect(shouldRunOtaCheck(false, true)).toBe(false);
  });

  it('shows downloading bar silently, ready prompt until Later, and formats real % without fake MB', () => {
    expect(getOtaBannerMode({ downloading: true, updateReady: false, dismissed: false })).toBe('downloading');
    expect(getOtaBannerMode({ downloading: false, updateReady: true, dismissed: false })).toBe('ready');
    expect(getOtaBannerMode({ downloading: false, updateReady: true, dismissed: true })).toBe('hidden');
    expect(getOtaBannerMode({ downloading: false, updateReady: false, dismissed: false })).toBe('hidden');

    expect(formatOtaProgressPercent(null)).toBeNull();
    expect(formatOtaProgressPercent(0)).toBeNull();
    expect(formatOtaProgressPercent(0.42)).toBe('42%');
    expect(formatOtaProgressPercent(1)).toBe('100%');
  });
});

describe('Preview AdMob Test Unit Flag vs Production Live Defaults', () => {
  const prevFlag = process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS;
  afterEach(() => {
    if (prevFlag === undefined) {
      delete process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS;
    } else {
      process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS = prevFlag;
    }
  });

  it('uses live IDs in production when flag is unset and official Google test IDs when flag is true', () => {
    delete process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS;
    const prod = resolveEnvConfig(false);
    expect(prod.admob.bannerUnitId).toBe(PRODUCTION_ADMOB_DEFAULTS.bannerUnitId);
    expect(prod.admob.rewardedUnitId).toBe(PRODUCTION_ADMOB_DEFAULTS.rewardedUnitId);
    expect(prod.admob.isTestMode).toBe(false);

    process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS = 'true';
    const preview = resolveEnvConfig();
    expect(preview.admob.bannerUnitId).toBe(OFFICIAL_GOOGLE_TEST_AD_UNITS.banner);
    expect(preview.admob.rewardedUnitId).toBe(OFFICIAL_GOOGLE_TEST_AD_UNITS.rewarded);
    expect(preview.admob.isTestMode).toBe(true);
  });
});
