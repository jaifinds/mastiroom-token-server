import { PermissionsAndroid, Platform } from 'react-native';
import type * as AsyncStorageMod from '@react-native-async-storage/async-storage';
import type * as GoogleSignInMod from '@react-native-google-signin/google-signin';
import type * as FirebaseAppMod from 'firebase/app';
import type * as FirebaseAuthMod from 'firebase/auth';
import type * as FirebaseFirestoreMod from 'firebase/firestore';
import type * as LiveKitRNMod from '@livekit/react-native';
import type * as LiveKitClientMod from 'livekit-client';
import type * as AdMobMod from 'react-native-google-mobile-ads';
import { ENV_CONFIG, validateProductionEnv } from '@/config';
import type { AdMobClientDriver } from '@/services/ads';
import {
  initFirebaseAuthWithPersistence,
  type AsyncStorageLike,
  type FirebaseClientBundle,
  type FirebaseAuthUser,
} from '@/services/firebase';
import type { LiveKitClientDriver } from '@/services/livekit';
import { registerProductionDrivers } from '@/services/ServiceContainer';
import type { AdConsentState, MicPermissionState } from '@/types';

let bootstrapped = false;
let productionActive = false;
const driverInitErrors: Record<string, string> = {};

function mapFirebaseUser(user: FirebaseAuthMod.User | null): FirebaseAuthUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    isAnonymous: user.isAnonymous,
    email: user.email,
    phoneNumber: user.phoneNumber,
    displayName: user.displayName,
  };
}

function buildFirebaseBundle(): FirebaseClientBundle {
  // Static require() strings so Metro bundles them cleanly in production EAS builds
  // without breaking Jest/Expo Go when EXPO_PUBLIC_USE_MOCK_SERVICES=true.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fbApp = require('firebase/app') as typeof FirebaseAppMod;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fbAuth = require('firebase/auth') as typeof FirebaseAuthMod;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fbStore = require('firebase/firestore') as typeof FirebaseFirestoreMod;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const asyncStorageMod = require('@react-native-async-storage/async-storage') as {
    default?: typeof AsyncStorageMod;
  };
  const asyncStorage = asyncStorageMod.default ?? asyncStorageMod;

  const isAndroid = Platform.OS === 'android';
  const apiKey = isAndroid
    ? ENV_CONFIG.firebase.androidApiKey || ENV_CONFIG.firebase.apiKey
    : ENV_CONFIG.firebase.apiKey || ENV_CONFIG.firebase.androidApiKey;
  const appId = isAndroid
    ? ENV_CONFIG.firebase.androidAppId || ENV_CONFIG.firebase.appId
    : ENV_CONFIG.firebase.appId || ENV_CONFIG.firebase.androidAppId;

  const app =
    fbApp.getApps().length > 0
      ? fbApp.getApp()
      : fbApp.initializeApp({
          apiKey,
          authDomain: ENV_CONFIG.firebase.authDomain,
          projectId: ENV_CONFIG.firebase.projectId,
          storageBucket: ENV_CONFIG.firebase.storageBucket,
          messagingSenderId: ENV_CONFIG.firebase.messagingSenderId,
          appId,
          measurementId: ENV_CONFIG.firebase.measurementId || undefined,
        });

  // Persist Firebase Auth sessions across app restarts using AsyncStorage on React Native.
  // In firebase@13.5.1, require('firebase/auth') hits the CJS entry which omits
  // getReactNativePersistence; initFirebaseAuthWithPersistence checks firebase/auth,
  // @firebase/auth, and falls back to an exact LOCAL AsyncStorage Persistence class
  // (NEVER calling getAuth() before initializeAuth() or silently dropping to memory-only auth).
  let rnGetReactNativePersistence: ((storage: AsyncStorageLike) => unknown) | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const coreAuth = require('@firebase/auth') as {
      getReactNativePersistence?: (storage: AsyncStorageLike) => unknown;
    };
    rnGetReactNativePersistence = coreAuth.getReactNativePersistence;
  } catch {
    rnGetReactNativePersistence = undefined;
  }

  const fbAuthWithRn = fbAuth as typeof FirebaseAuthMod & {
    getReactNativePersistence?: (storage: AsyncStorageLike) => unknown;
  };
  const { auth, persistenceSource, reusedExisting } = initFirebaseAuthWithPersistence({
    app,
    storage: asyncStorage as unknown as AsyncStorageLike,
    initializeAuth: (a, d) =>
      fbAuth.initializeAuth(a, d as FirebaseAuthMod.Dependencies),
    getAuth: (a) => fbAuth.getAuth(a),
    getReactNativePersistence: fbAuthWithRn.getReactNativePersistence,
    rnGetReactNativePersistence,
  });
  console.warn('[MastiRoom Auth] Initialized', { persistenceSource, reusedExisting });
  const db = fbStore.getFirestore(app);

  const splitSegments = (path: string): [string, ...string[]] => {
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 0) {
      throw new Error(`Invalid Firestore path: "${path}"`);
    }
    return parts as [string, ...string[]];
  };

  return {
    auth: {
      getCurrentUser: () => mapFirebaseUser(auth.currentUser),
      waitForAuthReady: async () => {
        const readyFn = (auth as { authStateReady?: () => Promise<void> }).authStateReady;
        if (typeof readyFn === 'function') {
          await readyFn.call(auth);
        }
      },
      onAuthStateChanged: (listener) =>
        fbAuth.onAuthStateChanged(auth, (u) => listener(mapFirebaseUser(u))),
      signInAnonymously: async () => {
        const cred = await fbAuth.signInAnonymously(auth);
        return mapFirebaseUser(cred.user)!;
      },
      signInWithGoogleIdToken: async (idToken: string) => {
        const credential = fbAuth.GoogleAuthProvider.credential(idToken);
        const cred = await fbAuth.signInWithCredential(auth, credential);
        return mapFirebaseUser(cred.user)!;
      },
      getIdToken: async (forceRefresh?: boolean) => {
        if (!auth.currentUser) return null;
        return auth.currentUser.getIdToken(forceRefresh);
      },
      deleteCurrentUser: async () => {
        if (!auth.currentUser) return;
        await fbAuth.deleteUser(auth.currentUser);
      },
      signOut: async () => {
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { GoogleSignin } = require('@react-native-google-signin/google-signin') as typeof GoogleSignInMod;
          await GoogleSignin.signOut().catch(() => undefined);
        } catch {
          // Native Google Sign-In may not be linked in non-Google environments
        }
        await fbAuth.signOut(auth);
      },
    },
    firestore: {
      getDoc: async <T extends Record<string, unknown>>(path: string): Promise<T | null> => {
        const ref = fbStore.doc(db, ...splitSegments(path));
        const snap = await fbStore.getDoc(ref);
        return snap.exists() ? (snap.data() as T) : null;
      },
      setDoc: async (path: string, data: Record<string, unknown>, merge = false) => {
        const ref = fbStore.doc(db, ...splitSegments(path));
        if (merge) {
          await fbStore.setDoc(ref, data, { merge: true });
        } else {
          await fbStore.setDoc(ref, data);
        }
      },
      deleteDoc: async (path: string) => {
        const ref = fbStore.doc(db, ...splitSegments(path));
        await fbStore.deleteDoc(ref);
      },
      queryCollection: async <T extends Record<string, unknown>>(
        collectionPath: string,
        filters?: Array<{ field: string; op: '==' | '!='; value: unknown }>,
      ) => {
        const colRef = fbStore.collection(db, ...splitSegments(collectionPath));
        const constraints = (filters ?? []).map((f) => fbStore.where(f.field, f.op, f.value));
        const q = constraints.length > 0 ? fbStore.query(colRef, ...constraints) : fbStore.query(colRef);
        const snapshot = await fbStore.getDocs(q);
        return snapshot.docs.map((d) => ({ id: d.id, data: d.data() as T }));
      },
      onDocSnapshot: <T extends Record<string, unknown>>(
        path: string,
        callback: (data: T | null) => void,
      ) => {
        const ref = fbStore.doc(db, ...splitSegments(path));
        return fbStore.onSnapshot(
          ref,
          (snap) => {
            callback(snap.exists() ? (snap.data() as T) : null);
          },
          () => {
            callback(null);
          },
        );
      },
    },
  };
}

function buildLiveKitDriver(): LiveKitClientDriver {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const lkRN = require('@livekit/react-native') as typeof LiveKitRNMod;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const lk = require('livekit-client') as typeof LiveKitClientMod;

  lkRN.registerGlobals();

  let activeRoom: LiveKitClientMod.Room | null = null;
  let audioPollTimer: ReturnType<typeof setInterval> | null = null;

  const stopAudioPolling = () => {
    if (audioPollTimer) {
      clearInterval(audioPollTimer);
      audioPollTimer = null;
    }
  };

  return {
    requestMicrophonePermission: async (): Promise<MicPermissionState> => {
      if (Platform.OS !== 'android') {
        return 'granted';
      }
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
        title: 'Microphone Permission',
        message: 'Jokoo uses your microphone for live turn-by-turn voice games.',
        buttonPositive: 'Allow',
        buttonNegative: 'Deny',
      });
      if (res === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
      if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return 'blocked';
      return 'denied';
    },
    connectAudioRoom: async (options) => {
      stopAudioPolling();
      if (activeRoom) {
        await activeRoom.disconnect().catch(() => undefined);
        activeRoom = null;
      }

      await lkRN.AudioSession.startAudioSession().catch(() => undefined);

      const room = new lk.Room({
        adaptiveStream: true,
        dynacast: true,
        publishDefaults: {
          red: options.enableOpusRed,
          audioPreset: lk.AudioPresets.speech,
        },
      });

      room.on(lk.RoomEvent.ActiveSpeakersChanged, (speakers) => {
        options.onActiveSpeakersChanged(speakers.map((s) => s.identity));
      });

      room.on(lk.RoomEvent.Reconnecting, () => {
        options.onReconnecting?.();
      });

      room.on(lk.RoomEvent.Reconnected, () => {
        options.onReconnected?.();
      });

      room.on(lk.RoomEvent.Disconnected, () => {
        stopAudioPolling();
        options.onAudioLevelChanged?.(0);
        options.onDisconnected();
      });

      await room.connect(options.serverUrl, options.token, {
        autoSubscribe: true,
      });
      activeRoom = room;

      if (options.onAudioLevelChanged) {
        audioPollTimer = setInterval(() => {
          if (!activeRoom) return;
          let peak = activeRoom.localParticipant.audioLevel ?? 0;
          activeRoom.remoteParticipants.forEach((participant) => {
            if (participant.audioLevel > peak) {
              peak = participant.audioLevel;
            }
          });
          options.onAudioLevelChanged?.(Math.max(0, Math.min(1, peak)));
        }, 120);
      }
    },
    setMicrophoneEnabled: async (enabled: boolean) => {
      if (!activeRoom) return;
      await activeRoom.localParticipant.setMicrophoneEnabled(enabled);
    },
    setSpeakerOutputEnabled: async (enabled: boolean) => {
      if (!activeRoom) return;
      activeRoom.remoteParticipants.forEach((participant) => {
        participant.audioTrackPublications.forEach((pub) => {
          if (pub.track && 'setVolume' in pub.track && typeof pub.track.setVolume === 'function') {
            pub.track.setVolume(enabled ? 1 : 0);
          }
        });
      });
    },
    disconnect: async () => {
      stopAudioPolling();
      if (activeRoom) {
        await activeRoom.disconnect().catch(() => undefined);
        activeRoom = null;
      }
      await lkRN.AudioSession.stopAudioSession().catch(() => undefined);
    },
  };
}

function formatAdSdkError(err: unknown, adUnitId?: string): string {
  // Keep detailed technical error codes strictly in dev/logcat diagnostics,
  // never dumping raw SDK jargon on everyday players.
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; message?: unknown; userInfo?: { code?: unknown; message?: unknown } };
    const rawCode =
      typeof rec.code === 'string'
        ? rec.code
        : typeof rec.userInfo?.code === 'string'
          ? rec.userInfo.code
          : '';
    const rawMsg =
      typeof rec.message === 'string'
        ? rec.message
        : typeof rec.userInfo?.message === 'string'
          ? rec.userInfo.message
          : '';
    const code = rawCode.toLowerCase();
    const msgLower = rawMsg.toLowerCase();

    console.warn('[MastiRoom AdMob] AdEventType.ERROR', {
      code: rawCode || 'unknown',
      message: rawMsg || 'no message',
      adUnitId,
    });

    if (code.includes('network') || msgLower.includes('network')) {
      return 'No internet connection. Please check your network and try again.';
    }
    if (
      code.includes('no-fill') ||
      msgLower.includes('no fill') ||
      msgLower.includes('no ad')
    ) {
      return 'No ad available right now. Please try again in a moment.';
    }
    if (code.includes('invalid-request') || code.includes('app-id')) {
      return 'Ad is temporarily unavailable right now. Please try again later.';
    }
    if (code.includes('internal-error')) {
      return 'Unable to load an ad right now. Please try again shortly.';
    }
  }
  return 'Ad is unavailable right now. Please try again in a moment.';
}

function buildAdMobDriver(): AdMobClientDriver {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const admob = require('react-native-google-mobile-ads') as typeof AdMobMod;
  const mobileAdsFactory = admob.MobileAds ?? admob.default;

  let initPromise: Promise<void> | null = null;
  let sdkInitialized = false;
  let preloadedRewarded: AdMobMod.RewardedAd | null = null;
  let preloadedCacheKey: string | null = null;
  let preloadPromise: Promise<boolean> | null = null;
  let preloadPromiseKey: string | null = null;
  let lastLoadError = '';

  const cacheKeyFor = (options: { adUnitId: string; nonPersonalizedOnly: boolean }) =>
    `${options.adUnitId}:${options.nonPersonalizedOnly ? 'npa' : 'pa'}`;

  // Deduplicated single-flight MobileAds().initialize() (resets only on failure so retries work)
  const ensureInitialized = async (): Promise<void> => {
    if (!initPromise) {
      initPromise = mobileAdsFactory()
        .initialize()
        .then(() => {
          sdkInitialized = true;
        })
        .catch((err) => {
          initPromise = null;
          sdkInitialized = false;
          throw err;
        });
    }
    return initPromise;
  };

  const disposeAd = (ad: AdMobMod.RewardedAd | null) => {
    if (!ad) return;
    try {
      ad.removeAllListeners?.();
    } catch {
      // Ignore cleanup errors
    }
  };

  const attemptSinglePreload = (options: {
    adUnitId: string;
    nonPersonalizedOnly: boolean;
  }): Promise<boolean> =>
    new Promise<boolean>((resolve) => {
      const targetKey = cacheKeyFor(options);
      const localUnsubs: Array<() => void> = [];
      let candidate: AdMobMod.RewardedAd;

      try {
        candidate = admob.RewardedAd.createForAdRequest(options.adUnitId, {
          requestNonPersonalizedAdsOnly: options.nonPersonalizedOnly,
        });
      } catch (err) {
        lastLoadError = formatAdSdkError(err);
        resolve(false);
        return;
      }

      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(tid);
        for (const unsub of localUnsubs) {
          unsub();
        }
        if (ok) {
          disposeAd(preloadedRewarded);
          preloadedRewarded = candidate;
          preloadedCacheKey = targetKey;
          lastLoadError = '';
        } else {
          disposeAd(candidate);
        }
        resolve(ok);
      };

      const tid = setTimeout(() => {
        lastLoadError = 'Ad took too long to load. Please try again.';
        done(false);
      }, 15_000);

      // IMPORTANT: react-native-google-mobile-ads v15 REQUIRES RewardedAdEventType.LOADED
      // (passing AdEventType.LOADED throws synchronously in RewardedAd.addAdEventListener).
      localUnsubs.push(
        candidate.addAdEventListener(admob.RewardedAdEventType.LOADED, () => done(true)),
      );
      localUnsubs.push(
        candidate.addAdEventListener(admob.AdEventType.ERROR, (err) => {
          lastLoadError = formatAdSdkError(err, options.adUnitId);
          done(false);
        }),
      );

      try {
        candidate.load();
      } catch (err) {
        lastLoadError = formatAdSdkError(err);
        done(false);
      }
    });

  const preloadRewarded = async (options: {
    adUnitId: string;
    nonPersonalizedOnly: boolean;
  }): Promise<boolean> => {
    try {
      await ensureInitialized();
    } catch (err) {
      lastLoadError = formatAdSdkError(err);
      return false;
    }

    const targetKey = cacheKeyFor(options);
    if (preloadedRewarded && preloadedCacheKey === targetKey && preloadedRewarded.loaded) {
      return true;
    }
    if (preloadedRewarded && (preloadedCacheKey !== targetKey || !preloadedRewarded.loaded)) {
      disposeAd(preloadedRewarded);
      preloadedRewarded = null;
      preloadedCacheKey = null;
    }
    if (preloadPromise) {
      const prevOk = await preloadPromise;
      if (preloadPromiseKey === targetKey) {
        return prevOk && Boolean(preloadedRewarded?.loaded);
      }
      if (preloadedRewarded && preloadedCacheKey === targetKey && preloadedRewarded.loaded) {
        return true;
      }
    }

    preloadPromiseKey = targetKey;
    preloadPromise = (async () => {
      try {
        const firstOk = await attemptSinglePreload(options);
        if (firstOk) return true;
        // One short-backoff retry handles cold-start / transient network flakes
        await new Promise((r) => setTimeout(r, 1200));
        return await attemptSinglePreload(options);
      } finally {
        preloadPromise = null;
        preloadPromiseKey = null;
      }
    })();

    return preloadPromise;
  };

  return {
    isInitialized: () => sdkInitialized,
    getLastError: () => lastLoadError || null,
    requestUmpConsent: async (): Promise<AdConsentState> => {
      await ensureInitialized();
      try {
        const info = await admob.AdsConsent.gatherConsent({ tagForUnderAgeOfConsent: false });
        const choices = await admob.AdsConsent.getUserChoices().catch(() => null);
        if (info.status === admob.AdsConsentStatus.NOT_REQUIRED) {
          return {
            status: 'not_required',
            canRequestPersonalizedAds: Boolean(choices?.selectPersonalisedAds ?? info.canRequestAds ?? true),
          };
        }
        if (info.status === admob.AdsConsentStatus.OBTAINED) {
          return {
            status: 'obtained',
            canRequestPersonalizedAds: Boolean(choices?.selectPersonalisedAds ?? info.canRequestAds),
          };
        }
        if (info.status === admob.AdsConsentStatus.UNKNOWN) {
          return {
            status: 'unknown',
            canRequestPersonalizedAds: false,
          };
        }
        return {
          status: 'declined',
          canRequestPersonalizedAds: false,
        };
      } catch (err) {
        // Non-blocking fallback for India / non-EEA regions or missing UMP form
        console.warn('[MastiRoom UMP] Falling back to non-personalized ads:', err);
        return {
          status: 'not_required',
          canRequestPersonalizedAds: false,
        };
      }
    },
    preloadRewarded,
    showRewarded: async ({ adUnitId, nonPersonalizedOnly }) => {
      try {
        await ensureInitialized();
      } catch (err) {
        return {
          status: 'error',
          errorMessage: formatAdSdkError(err),
        };
      }

      const targetKey = cacheKeyFor({ adUnitId, nonPersonalizedOnly });
      if (!preloadedRewarded || preloadedCacheKey !== targetKey || !preloadedRewarded.loaded) {
        const ok = await preloadRewarded({ adUnitId, nonPersonalizedOnly });
        if (!ok || !preloadedRewarded || !preloadedRewarded.loaded) {
          return {
            status: 'no_ad',
            errorMessage: lastLoadError || 'No ad available right now. Please try again in a moment.',
          };
        }
      }

      const readyAd = preloadedRewarded;
      preloadedRewarded = null;
      preloadedCacheKey = null;

      return new Promise((resolve) => {
        let settled = false;
        let earnedReward = false;
        const rewardId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const unsubs: Array<() => void> = [];

        const finish = (result: {
          status: 'rewarded' | 'dismissed' | 'no_ad' | 'error';
          rewardId?: string;
          errorMessage?: string;
        }) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          for (const unsub of unsubs) {
            unsub();
          }
          disposeAd(readyAd);
          resolve(result);
        };

        // Stage 1: 10s timeout waiting for the ad Activity to open
        let timeoutId = setTimeout(() => {
          finish({
            status: 'error',
            errorMessage: 'Ad took too long to open. Please try again.',
          });
        }, 10_000);

        unsubs.push(
          readyAd.addAdEventListener(admob.AdEventType.OPENED, () => {
            // Stage 2: Once open, allow up to 90s for full video + end card
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => {
              finish(
                earnedReward
                  ? { status: 'rewarded', rewardId }
                  : { status: 'error', errorMessage: 'Ad closed unexpectedly. Please try again.' },
              );
            }, 90_000);
          }),
        );
        unsubs.push(
          readyAd.addAdEventListener(admob.RewardedAdEventType.EARNED_REWARD, () => {
            earnedReward = true;
          }),
        );
        unsubs.push(
          readyAd.addAdEventListener(admob.AdEventType.CLOSED, () => {
            finish(earnedReward ? { status: 'rewarded', rewardId } : { status: 'dismissed' });
          }),
        );
        unsubs.push(
          readyAd.addAdEventListener(admob.AdEventType.ERROR, (err) => {
            finish({
              status: 'no_ad',
              errorMessage: formatAdSdkError(err, adUnitId),
            });
          }),
        );

        try {
          readyAd.show().catch((err) => {
            finish({
              status: 'error',
              errorMessage: formatAdSdkError(err, adUnitId),
            });
          });
        } catch (err) {
          finish({
            status: 'error',
            errorMessage: formatAdSdkError(err, adUnitId),
          });
        }
      });
    },
    showInterstitial: async ({ adUnitId, nonPersonalizedOnly }) => {
      await ensureInitialized();
      return new Promise((resolve) => {
        const interstitial = admob.InterstitialAd.createForAdRequest(adUnitId, {
          requestNonPersonalizedAdsOnly: nonPersonalizedOnly,
        });
        let settled = false;
        const unsubs: Array<() => void> = [];

        const finish = (status: 'shown' | 'skipped' | 'error') => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          for (const unsub of unsubs) {
            unsub();
          }
          resolve(status);
        };

        const timeoutId = setTimeout(() => finish('skipped'), 10_000);

        unsubs.push(
          interstitial.addAdEventListener(admob.AdEventType.LOADED, () => {
            clearTimeout(timeoutId);
            interstitial.show().catch(() => finish('error'));
          }),
        );
        unsubs.push(
          interstitial.addAdEventListener(admob.AdEventType.CLOSED, () => finish('shown')),
        );
        unsubs.push(
          interstitial.addAdEventListener(admob.AdEventType.ERROR, () => finish('error')),
        );

        interstitial.load();
      });
    },
  };
}

function buildGoogleIdTokenProvider(): (() => Promise<string>) | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { GoogleSignin } = require('@react-native-google-signin/google-signin') as typeof GoogleSignInMod;
    return async () => {
      const webClientId = ENV_CONFIG.firebase.googleWebClientId;
      if (!webClientId) {
        throw new Error(
          'Google Sign-In requires EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (Firebase Web Client ID, client_type: 3) plus Android SHA-1 in Firebase Console.',
        );
      }
      GoogleSignin.configure({ webClientId });
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (response.type !== 'success' || !response.data.idToken) {
        throw new Error('Google Sign-In was cancelled or did not return an ID token.');
      }
      return response.data.idToken;
    };
  } catch (err) {
    console.warn('[MastiRoom] Native Google Sign-In module unavailable:', err);
    return undefined;
  }
}

/**
 * Registers real Firebase, Native Google Sign-In, LiveKit, and AdMob drivers when
 * `EXPO_PUBLIC_USE_MOCK_SERVICES=false` (production EAS APK/AAB builds).
 * Safe no-op in Jest tests and when mock mode is explicitly enabled.
 */
export function bootstrapProductionDrivers(): boolean {
  if (bootstrapped) return productionActive;
  bootstrapped = true;

  if (ENV_CONFIG.useMockServices || process.env.NODE_ENV === 'test') {
    productionActive = false;
    return false;
  }

  const envCheck = validateProductionEnv(ENV_CONFIG);
  if (!envCheck.ok) {
    console.warn(
      `[MastiRoom] Missing required production env vars: ${envCheck.missing.join(', ')}`,
    );
  }

  let firebase: FirebaseClientBundle | undefined;
  let livekit: LiveKitClientDriver | undefined;
  let admob: AdMobClientDriver | undefined;

  try {
    firebase = buildFirebaseBundle();
  } catch (err) {
    driverInitErrors.firebase = err instanceof Error ? err.message : String(err);
    console.error('[Jokoo] Firebase driver init error:', err);
  }

  const googleIdTokenProvider = buildGoogleIdTokenProvider();

  try {
    livekit = buildLiveKitDriver();
  } catch (err) {
    driverInitErrors.livekit = err instanceof Error ? err.message : String(err);
    console.warn('[Jokoo] LiveKit driver init error:', err);
  }

  try {
    admob = buildAdMobDriver();
  } catch (err) {
    driverInitErrors.admob = err instanceof Error ? err.message : String(err);
    console.warn('[Jokoo] AdMob driver init error:', err);
  }

  registerProductionDrivers({ firebase, googleIdTokenProvider, livekit, admob });
  productionActive = true;
  return true;
}

export function isProductionModeActive(): boolean {
  return productionActive;
}

export function getProductionBootstrapStatus(): {
  active: boolean;
  useMock: boolean;
  driverErrors: Record<string, string>;
} {
  return {
    active: productionActive,
    useMock: ENV_CONFIG.useMockServices,
    driverErrors: { ...driverInitErrors },
  };
}
