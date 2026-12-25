import type AsyncStorageMod from '@react-native-async-storage/async-storage';
import type { PlayerProfile } from '@/types';

const SESSION_KEY = '@mastiroom:auth_session_v1';

interface StorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

let inMemoryFallback: string | null = null;

function getAsyncStorage(): StorageLike | null {
  if (process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // Static require so Metro bundles AsyncStorage in Android/iOS builds without breaking Jest.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-async-storage/async-storage') as {
      default?: typeof AsyncStorageMod;
    };
    const instance = mod.default ?? (mod as unknown as StorageLike);
    return instance && typeof instance.getItem === 'function' ? instance : null;
  } catch {
    return null;
  }
}

export async function savePersistedSession(profile: PlayerProfile): Promise<void> {
  const payload = JSON.stringify(profile);
  const storage = getAsyncStorage();
  if (!storage) {
    inMemoryFallback = payload;
    return;
  }
  try {
    await storage.setItem(SESSION_KEY, payload);
  } catch {
    inMemoryFallback = payload;
  }
}

export async function loadPersistedSession(): Promise<PlayerProfile | null> {
  const storage = getAsyncStorage();
  try {
    const raw = storage ? await storage.getItem(SESSION_KEY) : inMemoryFallback;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.displayName !== 'string') {
      return null;
    }
    return parsed as PlayerProfile;
  } catch {
    return null;
  }
}

export async function clearPersistedSession(): Promise<void> {
  inMemoryFallback = null;
  const storage = getAsyncStorage();
  if (!storage) return;
  try {
    await storage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage clear errors during sign-out
  }
}
