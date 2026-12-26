export interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface FirebasePersistenceLike {
  readonly type: 'LOCAL';
  _isAvailable(): Promise<boolean>;
  _set(key: string, value: unknown): Promise<void>;
  _get<T>(key: string): Promise<T | null>;
  _remove(key: string): Promise<void>;
  _addListener(key: string, listener: unknown): void;
  _removeListener(key: string, listener: unknown): void;
}

export interface FirebasePersistenceConstructor {
  new (): FirebasePersistenceLike;
  type: 'LOCAL';
}

const STORAGE_PROBE_KEY = '__firebase_auth_persistence_check__';

/**
 * Pure React Native AsyncStorage Persistence class matching the exact contract of
 * `@firebase/auth`'s `getReactNativePersistence(storage)` (`dist/rn/index.js`).
 * Guarantees `LOCAL` AsyncStorage persistence even when `require('firebase/auth')`
 * resolves to a CJS/browser build that omits `getReactNativePersistence`.
 */
export function createAsyncStoragePersistence(
  storage: AsyncStorageLike,
): FirebasePersistenceConstructor {
  const PersistenceClass = class implements FirebasePersistenceLike {
    readonly type = 'LOCAL' as const;

    async _isAvailable(): Promise<boolean> {
      try {
        if (!storage || typeof storage.setItem !== 'function') {
          return false;
        }
        await storage.setItem(STORAGE_PROBE_KEY, '1');
        await storage.removeItem(STORAGE_PROBE_KEY);
        return true;
      } catch {
        return false;
      }
    }

    _set(key: string, value: unknown): Promise<void> {
      return storage.setItem(key, JSON.stringify(value));
    }

    async _get<T>(key: string): Promise<T | null> {
      const json = await storage.getItem(key);
      return json ? (JSON.parse(json) as T) : null;
    }

    _remove(key: string): Promise<void> {
      return storage.removeItem(key);
    }

    _addListener(_key: string, _listener: unknown): void {
      // Event listeners are not supported for React Native AsyncStorage.
    }

    _removeListener(_key: string, _listener: unknown): void {
      // Event listeners are not supported for React Native AsyncStorage.
    }
  };
  (PersistenceClass as unknown as FirebasePersistenceConstructor).type = 'LOCAL';
  return PersistenceClass as unknown as FirebasePersistenceConstructor;
}

export type PersistenceSource = 'firebase/auth' | '@firebase/auth' | 'async_storage_adapter';

export interface AuthInitDeps<TApp, TAuth> {
  app: TApp;
  storage: AsyncStorageLike;
  initializeAuth: (app: TApp, deps: { persistence: unknown }) => TAuth;
  getAuth: (app: TApp) => TAuth;
  getReactNativePersistence?: (storage: AsyncStorageLike) => unknown;
  rnGetReactNativePersistence?: (storage: AsyncStorageLike) => unknown;
}

/**
 * Initializes Firebase Auth with guaranteed React Native AsyncStorage persistence.
 * - NEVER calls `getAuth(app)` before `initializeAuth(app, { persistence })`.
 * - Only falls back to `getAuth(app)` when `initializeAuth` reports `auth/already-initialized`.
 */
export function initFirebaseAuthWithPersistence<TApp, TAuth>(
  deps: AuthInitDeps<TApp, TAuth>,
): { auth: TAuth; persistenceSource: PersistenceSource; reusedExisting: boolean } {
  let persistence: unknown;
  let persistenceSource: PersistenceSource;

  if (typeof deps.getReactNativePersistence === 'function') {
    persistence = deps.getReactNativePersistence(deps.storage);
    persistenceSource = 'firebase/auth';
  } else if (typeof deps.rnGetReactNativePersistence === 'function') {
    persistence = deps.rnGetReactNativePersistence(deps.storage);
    persistenceSource = '@firebase/auth';
  } else {
    persistence = createAsyncStoragePersistence(deps.storage);
    persistenceSource = 'async_storage_adapter';
  }

  try {
    const auth = deps.initializeAuth(deps.app, { persistence });
    return { auth, persistenceSource, reusedExisting: false };
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === 'auth/already-initialized' || /already-initialized/i.test(String(err))) {
      return {
        auth: deps.getAuth(deps.app),
        persistenceSource,
        reusedExisting: true,
      };
    }
    throw err;
  }
}

export type StartupRoute = 'loading' | 'login' | 'app';

/**
 * Pure root routing gate ensuring `App.tsx` waits for Firebase Auth's initial
 * AsyncStorage hydration before ever showing the Sign-In screen.
 */
export function resolveStartupRoute(
  isRestoringSession: boolean,
  hasPlayer: boolean,
): StartupRoute {
  if (hasPlayer) return 'app';
  if (isRestoringSession) return 'loading';
  return 'login';
}
