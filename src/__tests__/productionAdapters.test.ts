import { OFFICIAL_GOOGLE_TEST_AD_UNITS } from '@/config';
import { DEFAULT_DOB } from '@/domain';
import { AdMobAdvertisingService, type AdMobClientDriver } from '@/services/ads';
import {
  FirebaseAuthenticationService,
  FirebaseWordSubmissionService,
  type FirebaseClientBundle,
} from '@/services/firebase';
import { LiveKitVoiceRoomService, type LiveKitClientDriver } from '@/services/livekit';
import {
  AD_MESSAGES,
  MockAdvertisingService,
  MockAuthenticationService,
  MockVoiceRoomService,
  MockWordSubmissionService,
} from '@/services/mock';
import {
  checkTokenRateLimit,
  mintLiveKitAudioToken,
  resetTokenRateLimits,
  sanitizeTokenInput,
} from '../../server/livekit-token';

function createInMemoryFirebaseBundle(): {
  bundle: FirebaseClientBundle;
  store: Map<string, Record<string, unknown>>;
  deletedPaths: string[];
  authDeleted: () => boolean;
} {
  const store = new Map<string, Record<string, unknown>>();
  const deletedPaths: string[] = [];
  let userDeleted = false;
  let currentUser = {
    uid: 'uid-alice-1234',
    isAnonymous: true,
    email: null as string | null,
    phoneNumber: null as string | null,
    displayName: 'Alice',
  };

  const bundle: FirebaseClientBundle = {
    auth: {
      getCurrentUser: () => (userDeleted ? null : currentUser),
      signInAnonymously: async () => currentUser,
      signInWithGoogleIdToken: async () => {
        currentUser = {
          uid: 'uid-google-5678',
          isAnonymous: false,
          email: 'alice@example.com',
          phoneNumber: null,
          displayName: 'Alice G',
        };
        return currentUser;
      },
      getIdToken: async () => 'mock-id-token',
      deleteCurrentUser: async () => {
        userDeleted = true;
      },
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
        deletedPaths.push(path);
        store.delete(path);
      },
      queryCollection: async () => [],
      onDocSnapshot: () => () => undefined,
    },
  };

  return { bundle, store, deletedPaths, authDeleted: () => userDeleted };
}

describe('Firebase Adapters (Auth, Privacy Split & Admin Word Approval)', () => {
  it('separates public_profiles from users_private and deletes both on deleteAccount()', async () => {
    const { bundle, store, deletedPaths, authDeleted } = createInMemoryFirebaseBundle();
    const authSvc = new FirebaseAuthenticationService(
      bundle,
      new MockAuthenticationService(),
      async () => 'fake-google-id-token',
    );

    const profile = await authSvc.signInWithGoogle();
    expect(profile.dob).toBe(DEFAULT_DOB);

    const publicDoc = store.get(`public_profiles/${profile.id}`)!;
    const privateDoc = store.get(`users_private/${profile.id}`)!;

    // Strictly private fields must NEVER appear in public_profiles
    expect('dob' in publicDoc).toBe(false);
    expect('email' in publicDoc).toBe(false);
    expect('phone' in publicDoc).toBe(false);
    expect(publicDoc.age).toBeGreaterThan(20);
    expect(privateDoc.dob).toBe('2000-01-01');
    expect(privateDoc.email).toBe('alice@example.com');

    // In-app delete removes both Firestore documents and Firebase Auth account
    const del = await authSvc.deleteAccount();
    expect(del.ok).toBe(true);
    expect(deletedPaths).toContain(`public_profiles/${profile.id}`);
    expect(deletedPaths).toContain(`users_private/${profile.id}`);
    expect(authDeleted()).toBe(true);
    expect(authSvc.getCurrentPlayer()).toBeNull();
  });

  it('writes submitted words as pending_review and allows only ADMIN_UID to promote to live_words', async () => {
    const { bundle, store } = createInMemoryFirebaseBundle();
    const adminUid = 'admin-real-uid';
    const wordSvc = new FirebaseWordSubmissionService(
      bundle.firestore,
      new MockWordSubmissionService(adminUid),
      adminUid,
    );

    const sub = await wordSvc.submitWordPair('nature', 'Burj Khalifa', 'Eiffel Tower', 'uid-user-1');
    expect(sub.ok).toBe(true);
    const id = sub.submission!.id;
    expect(store.get(`submitted_words/${id}`)?.status).toBe('pending_review');
    expect(store.get(`live_words/live-${id}`)).toBeUndefined();

    const denied = await wordSvc.approveSubmittedWord(id, 'uid-user-1');
    expect(denied.ok).toBe(false);
    expect(denied.errorCode).toBe('UNAUTHORIZED_ADMIN');

    const approved = await wordSvc.approveSubmittedWord(id, adminUid);
    expect(approved.ok).toBe(true);
    expect(store.get(`submitted_words/${id}`)?.status).toBe('approved');
    expect(store.get(`live_words/live-${id}`)?.civilianWord).toBe('Burj Khalifa');
  });
});

describe('LiveKit Audio-Only Voice Adapter & Token Fallback', () => {
  it('fetches token via backend endpoint, connects audio-only Opus+RED, and falls back safely on error', async () => {
    let connectCalledWith: Record<string, unknown> | null = null;
    const driver: LiveKitClientDriver = {
      requestMicrophonePermission: async () => 'granted',
      connectAudioRoom: async (opts) => {
        connectCalledWith = opts as unknown as Record<string, unknown>;
      },
      setMicrophoneEnabled: async () => undefined,
      setSpeakerOutputEnabled: async () => undefined,
      disconnect: async () => undefined,
    };

    const voiceSvc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: 'https://token.example.com/api/livekit-token',
      serverUrl: 'wss://spyvoice-fstrv9j1.livekit.cloud',
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ token: 'signed.jwt.token', serverUrl: 'wss://spyvoice-fstrv9j1.livekit.cloud' }),
      }),
    });

    const connected = await voiceSvc.connect('CHAI24', 'player-1', ['player-1', 'player-2']);
    expect(connected.connectionState).toBe('connected');
    expect(connected.isMicEnabled).toBe(true);
    expect(connectCalledWith?.['audioOnly']).toBe(true);
    expect(connectCalledWith?.['enableOpusRed']).toBe(true);
    await voiceSvc.disconnect();

    // Error fallback stays graceful in non-strict mode (no crash)
    const fallbackSvc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: 'https://token.example.com/api/livekit-token',
      fetchFn: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    });
    const fbState = await fallbackSvc.connect('CHAI24', 'player-1', ['player-1']);
    expect(fbState.connectionState).toBe('connected');
    await fallbackSvc.disconnect();

    // Strict production mode surfaces exact server JSON error + code (never generic failure)
    const strictJsonErrSvc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: 'https://token.example.com/api/livekit-token',
      strictProduction: true,
      fetchFn: async () => ({
        ok: false,
        status: 503,
        json: async () => ({
          error: 'Token server is missing environment variable(s): LIVEKIT_API_SECRET',
          code: 'MISSING_ENV',
        }),
      }),
    });
    const jsonErrState = await strictJsonErrSvc.connect('CHAI24', 'player-1', ['player-1']);
    expect(jsonErrState.connectionState).toBe('error');
    expect(jsonErrState.errorMessage).toContain('MISSING_ENV');
    expect(jsonErrState.errorMessage).toContain('LIVEKIT_API_SECRET');

    // Empty/non-JSON HTTP 500 body (e.g. Vercel FUNCTION_INVOCATION_FAILED) surfaces clearly
    const strictEmpty500Svc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: 'https://token.example.com/api/livekit-token',
      strictProduction: true,
      fetchFn: async () => ({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error('Unexpected end of JSON input');
        },
      }),
    });
    const empty500State = await strictEmpty500Svc.connect('CHAI24', 'player-1', ['player-1']);
    expect(empty500State.connectionState).toBe('error');
    expect(empty500State.errorMessage).toContain('HTTP 500');
    expect(empty500State.errorMessage).toContain('Vercel');

    // Unique hangout room IDs must NOT be truncated to 6 chars
    let sentBody: Record<string, unknown> | null = null;
    const hangoutVoiceSvc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: 'https://token.example.com/api/livekit-token',
      fetchFn: async (_url, init) => {
        sentBody = JSON.parse(init.body) as Record<string, unknown>;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            token: 'hdr.pay.sig',
            url: 'wss://spyvoice-fstrv9j1.livekit.cloud',
          }),
        };
      },
    });
    await hangoutVoiceSvc.connect('hangout-abc123', 'player-1', ['player-1']);
    expect(sentBody?.['roomName']).toBe('HANGOUT-ABC123');
    expect(sentBody?.['identity']).toBe('player-1');
    await hangoutVoiceSvc.disconnect();

    // LiveKit "invalid token" error surfaces clear actionable message in strict mode
    const invalidTokenDriver: LiveKitClientDriver = {
      ...driver,
      connectAudioRoom: async () => {
        throw new Error('could not establish signal connection: invalid token');
      },
    };
    const invalidTokenSvc = new LiveKitVoiceRoomService({
      driver: invalidTokenDriver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: 'https://token.example.com/api/livekit-token',
      strictProduction: true,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          token: 'hdr.pay.sig',
          url: 'wss://spyvoice-fstrv9j1.livekit.cloud',
        }),
      }),
    });
    const invalidRes = await invalidTokenSvc.connect('MROOM1', 'player-1', ['player-1']);
    expect(invalidRes.connectionState).toBe('error');
    expect(invalidRes.errorMessage).toContain('LIVEKIT_API_KEY');
    expect(invalidRes.errorMessage).toContain('LIVEKIT_API_SECRET');

    // Strict production mode surfaces error instead of silently falling back to mock voice
    const strictSvc = new LiveKitVoiceRoomService({
      driver,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: '',
      strictProduction: true,
    });
    const errState = await strictSvc.connect('CHAI24', 'player-1', ['player-1']);
    expect(errState.connectionState).toBe('error');
    expect(errState.errorMessage).toContain('EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT');
  });
});

describe('AdMob + UMP Consent Adapter', () => {
  it('enforces UMP consent, onRewardedEarned-only credit, early close & load error messages', async () => {
    let nextResult: { status: 'rewarded' | 'dismissed' | 'no_ad'; rewardId?: string } = {
      status: 'rewarded',
      rewardId: 'rew-123456',
    };
    const driver: AdMobClientDriver = {
      requestUmpConsent: async () => ({ status: 'obtained', canRequestPersonalizedAds: true }),
      showRewarded: async ({ adUnitId }) => {
        expect(adUnitId).toBe(OFFICIAL_GOOGLE_TEST_AD_UNITS.rewarded);
        return nextResult;
      },
      showInterstitial: async () => 'shown',
    };

    const adSvc = new AdMobAdvertisingService(driver, new MockAdvertisingService(0));
    const consent = await adSvc.requestConsentIfRequired();
    expect(consent.status).toBe('obtained');

    // Early dismiss -> 0 coins + exact message
    nextResult = { status: 'dismissed' };
    let earned: string | null = null;
    const cancelled = await adSvc.showRewardedAd(20, { onRewardedEarned: (id) => (earned = id) });
    expect(cancelled.rewardCoins).toBe(0);
    expect(cancelled.errorMessage).toBe(AD_MESSAGES.earlyDismiss);
    expect(earned).toBeNull();

    // Load/network failure -> 0 coins + exact "No ads found" message
    nextResult = { status: 'no_ad' };
    const noAd = await adSvc.showRewardedAd(20);
    expect(noAd.rewardCoins).toBe(0);
    expect(noAd.errorMessage).toBe(AD_MESSAGES.noAdFound);

    // Full verified completion -> fires callback with rewardId
    nextResult = { status: 'rewarded', rewardId: 'rew-987654' };
    const ok = await adSvc.showRewardedAd(20, { onRewardedEarned: (id) => (earned = id) });
    expect(ok.status).toBe('rewarded');
    expect(ok.rewardToken).toBe('ad:rew-987654');
    expect(earned).toBe('rew-987654');
  });
});

describe('Standalone LiveKit Token Endpoint (server/livekit-token.ts)', () => {
  const prevUrl = process.env.LIVEKIT_URL;
  const prevKey = process.env.LIVEKIT_API_KEY;
  const prevSecret = process.env.LIVEKIT_API_SECRET;

  beforeAll(() => {
    process.env.LIVEKIT_URL = 'wss://spyvoice-fstrv9j1.livekit.cloud';
    process.env.LIVEKIT_API_KEY = 'test_key_placeholder';
    process.env.LIVEKIT_API_SECRET = 'test_secret_placeholder_for_unit_tests_only';
  });

  afterAll(() => {
    process.env.LIVEKIT_URL = prevUrl;
    process.env.LIVEKIT_API_KEY = prevKey;
    process.env.LIVEKIT_API_SECRET = prevSecret;
  });

  it('mints an audio-only HS256 JWT and enforces sanitization & rate limiting', () => {
    const token = mintLiveKitAudioToken({
      roomName: 'chai24',
      participantIdentity: 'user_42',
      participantName: 'Aarya',
    });
    const parts = token.split('.');
    expect(parts).toHaveLength(3);

    const payload = JSON.parse(
      Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'),
    ) as { video: { room: string; canPublishSources: string[]; canPublish: boolean; canPublishData: boolean } };

    expect(payload.video.room).toBe('CHAI24');
    expect(payload.video.canPublish).toBe(true);
    expect(payload.video.canPublishData).toBe(true);
    expect(payload.video.canPublishSources).toEqual(['microphone']);

    expect(() =>
      sanitizeTokenInput({ roomName: '__proto__', participantIdentity: 'u1', participantName: 'X' }),
    ).toThrow();

    resetTokenRateLimits();
    for (let i = 0; i < 15; i += 1) {
      expect(checkTokenRateLimit('ip:1.2.3.4', 1000)).toBe(true);
    }
    expect(checkTokenRateLimit('ip:1.2.3.4', 1000)).toBe(false);
  });
});
