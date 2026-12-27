import type AsyncStorageMod from '@react-native-async-storage/async-storage';
import type { ActiveMatchSession } from '@/domain/matchPresence';
import type { PlayerProfile } from '@/types';

const SESSION_KEY = '@mastiroom:auth_session_v1';
const ACTIVE_MATCH_KEY = '@jokoo:active_match_v1';
// Separate per-install key (never cleared on signOut or account switch)
const INSTALL_WELCOME_KEY = '@mastiroom:install_welcome_seen_v1';

interface StorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

let inMemoryFallback: string | null = null;
let inMemoryActiveMatch: string | null = null;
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

export interface PersistedDailyTasksState {
  dateKey: string;
  roundsPlayed: number;
  wins: number;
  friendsAction: number;
  activeness: number;
  claimedTaskIds: string[];
  claimedMilestones: number[];
}

const DAILY_TASKS_KEY_PREFIX = '@mastiroom:daily_tasks_v1:';
const dailyMemoryFallback = new Map<string, string>();

export async function saveDailyTasksState(state: PersistedDailyTasksState): Promise<void> {
  const key = `${DAILY_TASKS_KEY_PREFIX}${state.dateKey}`;
  const payload = JSON.stringify(state);
  const storage = getAsyncStorage();
  if (!storage) {
    dailyMemoryFallback.set(key, payload);
    return;
  }
  try {
    await storage.setItem(key, payload);
  } catch {
    dailyMemoryFallback.set(key, payload);
  }
}

export async function loadDailyTasksState(dateKey: string): Promise<PersistedDailyTasksState | null> {
  const key = `${DAILY_TASKS_KEY_PREFIX}${dateKey}`;
  const storage = getAsyncStorage();
  try {
    const raw = storage ? await storage.getItem(key) : (dailyMemoryFallback.get(key) ?? null);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDailyTasksState>;
    if (!parsed || parsed.dateKey !== dateKey) return null;
    return {
      dateKey,
      roundsPlayed: typeof parsed.roundsPlayed === 'number' ? parsed.roundsPlayed : 0,
      wins: typeof parsed.wins === 'number' ? parsed.wins : 0,
      friendsAction: typeof parsed.friendsAction === 'number' ? parsed.friendsAction : 0,
      activeness: typeof parsed.activeness === 'number' ? parsed.activeness : 0,
      claimedTaskIds: Array.isArray(parsed.claimedTaskIds) ? parsed.claimedTaskIds : [],
      claimedMilestones: Array.isArray(parsed.claimedMilestones) ? parsed.claimedMilestones : [],
    };
  } catch {
    return null;
  }
}

/** Test-only helper to reset the per-install welcome flag in Jest. */
export function resetInstallWelcomeForTests(): void {
  inMemoryInstallWelcomeSeen = false;
  inMemoryActiveMatch = null;
  dailyMemoryFallback.clear();
}

export async function saveActiveMatchSession(session: ActiveMatchSession): Promise<void> {
  const payload = JSON.stringify(session);
  inMemoryActiveMatch = payload;
  const storage = getAsyncStorage();
  if (!storage) return;
  try {
    await storage.setItem(ACTIVE_MATCH_KEY, payload);
  } catch {
    // Keep in-memory fallback
  }
}

export async function loadActiveMatchSession(): Promise<ActiveMatchSession | null> {
  const storage = getAsyncStorage();
  try {
    const raw = storage ? await storage.getItem(ACTIVE_MATCH_KEY) : inMemoryActiveMatch;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveMatchSession>;
    if (
      !parsed ||
      (parsed.game !== 'spy' &&
        parsed.game !== 'tricksters' &&
        parsed.game !== 'hide_and_seek' &&
        parsed.game !== 'guess_drawing') ||
      typeof parsed.roomId !== 'string' ||
      typeof parsed.roomCode !== 'string' ||
      typeof parsed.playerId !== 'string' ||
      typeof parsed.phase !== 'string' ||
      typeof parsed.savedAt !== 'number'
    ) {
      return null;
    }
    return parsed as ActiveMatchSession;
  } catch {
    return null;
  }
}

export async function clearActiveMatchSession(): Promise<void> {
  inMemoryActiveMatch = null;
  const storage = getAsyncStorage();
  if (!storage) return;
  try {
    await storage.removeItem(ACTIVE_MATCH_KEY);
  } catch {
    // Ignore storage clear errors
  }
}
