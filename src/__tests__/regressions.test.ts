import {
  DEFAULT_LIVEKIT_TOKEN_ENDPOINT,
  OFFICIAL_GOOGLE_TEST_AD_UNITS,
  PRODUCTION_ADMOB_DEFAULTS,
  resolveEnvConfig,
} from '@/config';
import { AdMobAdvertisingService } from '@/services/ads';
import { LiveKitVoiceRoomService, type LiveKitClientDriver } from '@/services/livekit';
import { MockVoiceRoomService } from '@/services/mock';

describe('Regression Fixes: Env Defaults, AdMob Idle, and Token Server Errors', () => {
  const savedMock = process.env.EXPO_PUBLIC_USE_MOCK_SERVICES;
  const savedEndpoint = process.env.EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT;
  const savedTestAds = process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS;

  afterEach(() => {
    if (savedMock === undefined) delete process.env.EXPO_PUBLIC_USE_MOCK_SERVICES;
    else process.env.EXPO_PUBLIC_USE_MOCK_SERVICES = savedMock;

    if (savedEndpoint === undefined) delete process.env.EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT;
    else process.env.EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT = savedEndpoint;

    if (savedTestAds === undefined) delete process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS;
    else process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS = savedTestAds;
  });

  it('defaults useMockServices to false and replaces placeholder/blank token endpoint in non-dev runtime', () => {
    delete process.env.EXPO_PUBLIC_USE_MOCK_SERVICES;
    delete process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS;
    process.env.EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT =
      'https://your-free-host.example.com/api/livekit-token';

    const prod = resolveEnvConfig(false);
    expect(prod.useMockServices).toBe(false);
    expect(prod.livekit.tokenEndpoint).toBe(DEFAULT_LIVEKIT_TOKEN_ENDPOINT);
    expect(prod.admob.bannerUnitId).toBe(PRODUCTION_ADMOB_DEFAULTS.bannerUnitId);
    expect(prod.admob.rewardedUnitId).toBe(PRODUCTION_ADMOB_DEFAULTS.rewardedUnitId);

    // Blank token endpoint also falls back to real Vercel server in non-dev runtime
    delete process.env.EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT;
    expect(resolveEnvConfig(false).livekit.tokenEndpoint).toBe(DEFAULT_LIVEKIT_TOKEN_ENDPOINT);

    // Preview test ad flag keeps official Google test IDs while mock stays false
    process.env.EXPO_PUBLIC_ADMOB_USE_TEST_IDS = 'true';
    const preview = resolveEnvConfig(true);
    expect(preview.admob.bannerUnitId).toBe(OFFICIAL_GOOGLE_TEST_AD_UNITS.banner);
    expect(preview.admob.rewardedUnitId).toBe(OFFICIAL_GOOGLE_TEST_AD_UNITS.rewarded);
    expect(preview.admob.isTestMode).toBe(true);

    // Dev/Jest still defaults useMockServices to true when unset
    delete process.env.EXPO_PUBLIC_USE_MOCK_SERVICES;
    expect(resolveEnvConfig(true).useMockServices).toBe(true);
  });

  it('never leaves AdMob diagnostics silently stuck on idle when native driver is missing', async () => {
    const adSvc = new AdMobAdvertisingService(null, null, true);
    await adSvc.preloadRewardedAd();
    let diag = adSvc.getDiagnostics();
    expect(diag.rewardedState).toBe('error');
    expect(diag.rewardedLastError).toMatch(/unavailable/i);
    expect(diag.lastAttemptAt).not.toBeNull();

    const adSvc2 = new AdMobAdvertisingService(null, null, true);
    await adSvc2.requestConsentIfRequired();
    diag = adSvc2.getDiagnostics();
    expect(diag.rewardedState).toBe('error');
    expect(diag.rewardedLastError).toMatch(/unavailable/i);
  });

  it('surfaces host + timeout/missing-token errors clearly in LiveKitVoiceRoomService', async () => {
    const driver: LiveKitClientDriver = {
      requestMicrophonePermission: async () => 'granted',
      connectAudioRoom: async () => undefined,
      setMicrophoneEnabled: async () => undefined,
      setSpeakerOutputEnabled: async () => undefined,
      disconnect: async () => undefined,
    };

    const abortedSvc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: DEFAULT_LIVEKIT_TOKEN_ENDPOINT,
      strictProduction: true,
      fetchFn: async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      },
    });
    const timeoutState = await abortedSvc.connect('ROOM12', 'user-1', ['user-1']);
    expect(timeoutState.connectionState).toBe('error');
    expect(timeoutState.errorMessage).toContain('mastiroom-token-server.vercel.app');
    expect(timeoutState.errorMessage).toMatch(/timed out/i);

    const noAuthSvc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: DEFAULT_LIVEKIT_TOKEN_ENDPOINT,
      strictProduction: true,
      getAuthToken: async () => null,
      fetchFn: async () => ({
        ok: false,
        status: 401,
        json: async () => ({
          error: 'Missing Authorization Bearer Firebase ID token.',
          code: 'UNAUTHORIZED',
        }),
      }),
    });
    const unauthState = await noAuthSvc.connect('ROOM12', 'user-1', ['user-1']);
    expect(unauthState.connectionState).toBe('error');
    expect(unauthState.errorMessage).toContain('HTTP 401');
    expect(unauthState.errorMessage).toMatch(/firebase session token/i);
  });
});
