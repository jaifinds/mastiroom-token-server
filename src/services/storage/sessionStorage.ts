import type AsyncStorageMod from '@react-native-async-storage/async-storage';
import type { PlayerProfile } from '@/types';

const SESSION_KEY = '@mastiroom:auth_session_v1';
// Separate per-install key (never cleared on signOut or account switch)
const INSTALL_WELCOME_KEY = '@mastiroom:install_welcome_seen_v1';

interface StorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

let inMemoryFallback: string | null = null;
let inMemoryInstallWelcomeSeen = false;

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
    // Intentionally preserves INSTALL_WELCOME_KEY so welcome screen shows once per install.
    await storage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage clear errors during sign-out
  }
}

export async function hasSeenInstallWelcome(): Promise<boolean> {
  const storage = getAsyncStorage();
  if (!storage) {
    return inMemoryInstallWelcomeSeen;
  }
  try {
    const raw = await storage.getItem(INSTALL_WELCOME_KEY);
    return raw === 'true';
  } catch {
    return inMemoryInstallWelcomeSeen;
  }
}

export async function markInstallWelcomeSeen(): Promise<void> {
  inMemoryInstallWelcomeSeen = true;
  const storage = getAsyncStorage();
  if (!storage) return;
  try {
    await storage.setItem(INSTALL_WELCOME_KEY, 'true');
  } catch {
    // Ignore storage write failure; in-memory flag prevents repeat in current session
  }
}

/** Test-only helper to reset the per-install welcome flag in Jest. */
export function resetInstallWelcomeForTests(): void {
  inMemoryInstallWelcomeSeen = false;
}
