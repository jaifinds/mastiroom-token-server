import {
  FirebaseAuthenticationService,
  createAsyncStoragePersistence,
  initFirebaseAuthWithPersistence,
  resolveStartupRoute,
  type AsyncStorageLike,
  type FirebaseAuthUser,
  type FirebaseClientBundle,
} from '@/services/firebase';
import { MockAuthenticationService } from '@/services/mock';

function createMemoryStorage(): AsyncStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v);
    },
    removeItem: async (k) => {
      map.delete(k);
    },
  };
}

describe('Firebase Auth React Native Persistence Initialization', () => {
  it('uses getReactNativePersistence(AsyncStorage) directly and never calls getAuth() before initializeAuth()', () => {
    const order: string[] = [];
    const storage = createMemoryStorage();
    const fakePersistence = { marker: 'rn-persistence' };

    const result = initFirebaseAuthWithPersistence({
      app: { name: 'app' },
      storage,
      getReactNativePersistence: (s) => {
        expect(s).toBe(storage);
        return fakePersistence;
      },
      initializeAuth: (_app, deps) => {
        order.push('initializeAuth');
        expect(deps.persistence).toBe(fakePersistence);
        return { kind: 'auth-instance' };
      },
      getAuth: () => {
        order.push('getAuth');
        return { kind: 'fallback-auth' };
      },
    });

    expect(order).toEqual(['initializeAuth']);
    expect(result.persistenceSource).toBe('firebase/auth');
    expect(result.reusedExisting).toBe(false);
  });

  it('falls back to @firebase/auth or exact AsyncStorage LOCAL adapter (never silent memory-only getAuth)', async () => {
    const storage = createMemoryStorage();
    const rnResult = initFirebaseAuthWithPersistence({
      app: { name: 'app' },
      storage,
      rnGetReactNativePersistence: () => ({ marker: 'core-rn' }),
      initializeAuth: (_app, deps) => {
        expect(deps.persistence).toEqual({ marker: 'core-rn' });
        return { id: 'core' };
      },
      getAuth: () => {
        throw new Error('getAuth must not be called first');
      },
    });
    expect(rnResult.persistenceSource).toBe('@firebase/auth');

    // When both exports are absent (e.g. firebase@13 CJS bundle), constructs LOCAL AsyncStorage adapter
    let capturedPersistence: unknown;
    const adapterResult = initFirebaseAuthWithPersistence({
      app: { name: 'app' },
      storage,
      initializeAuth: (_app, deps) => {
        capturedPersistence = deps.persistence;
        return { id: 'adapter' };
      },
      getAuth: () => {
        throw new Error('getAuth must not be called first');
      },
    });
    expect(adapterResult.persistenceSource).toBe('async_storage_adapter');

    const PersistenceCtor = capturedPersistence as ReturnType<typeof createAsyncStoragePersistence>;
    expect(PersistenceCtor.type).toBe('LOCAL');
    const instance = new PersistenceCtor();
    expect(instance.type).toBe('LOCAL');
    expect(await instance._isAvailable()).toBe(true);
    await instance._set('firebase:authUser:test', { uid: 'u-persisted' });
    expect(await instance._get<{ uid: string }>('firebase:authUser:test')).toEqual({
      uid: 'u-persisted',
    });
    await instance._remove('firebase:authUser:test');
    expect(await instance._get('firebase:authUser:test')).toBeNull();
  });

  it('reuses getAuth() strictly on auth/already-initialized (hot reload)', () => {
    const reused = initFirebaseAuthWithPersistence({
      app: { name: 'app' },
      storage: createMemoryStorage(),
      initializeAuth: () => {
        const err = new Error('already-initialized') as Error & { code: string };
        err.code = 'auth/already-initialized';
        throw err;
      },
      getAuth: () => ({ id: 'existing-auth' }),
    });
    expect(reused.reusedExisting).toBe(true);
    expect(reused.auth).toEqual({ id: 'existing-auth' });
  });
});

describe('Startup Auth Gate & restoreSession()', () => {
  it('routes to loading while restoring, login only if null after hydration, and app when signed in', () => {
    expect(resolveStartupRoute(true, false)).toBe('loading');
    expect(resolveStartupRoute(false, false)).toBe('login');
    expect(resolveStartupRoute(false, true)).toBe('app');
    expect(resolveStartupRoute(true, true)).toBe('app');
  });

  it('waits for waitForAuthReady / onAuthStateChanged before resolving session (no premature login)', async () => {
    let hydratedUser: FirebaseAuthUser | null = null;
    const bundle: FirebaseClientBundle = {
      auth: {
        getCurrentUser: () => hydratedUser,
        waitForAuthReady: async () => {
          await new Promise((r) => setTimeout(r, 25));
          hydratedUser = {
            uid: 'uid-return-1',
            isAnonymous: false,
            email: 'user@example.com',
            phoneNumber: null,
            displayName: 'ReturningUser',
          };
        },
        onAuthStateChanged: (listener) => {
          setTimeout(() => listener(hydratedUser), 10);
          return () => undefined;
        },
        signInAnonymously: async () => hydratedUser!,
        signInWithGoogleIdToken: async () => hydratedUser!,
        getIdToken: async () => 'id-tok',
        deleteCurrentUser: async () => undefined,
        signOut: async () => undefined,
      },
      firestore: {
        getDoc: async () => null,
        setDoc: async () => undefined,
        deleteDoc: async () => undefined,
        queryCollection: async () => [],
        onDocSnapshot: () => () => undefined,
      },
    };

    const authSvc = new FirebaseAuthenticationService(
      bundle,
      new MockAuthenticationService(),
      undefined,
      true,
    );
    const restored = await authSvc.restoreSession();
    expect(restored?.id).toBe('uid-return-1');
    expect(restored?.displayName).toBe('ReturningUser');
  });
});
