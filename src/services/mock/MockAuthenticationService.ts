import { DEFAULT_AVATAR_ID, DEFAULT_BADGE_ID, XP_CONFIG } from '@/constants';
import { DEFAULT_DOB, computeLevelProgress, validateProfileInput } from '@/domain';
import type { AuthenticationService } from '@/services/interfaces';
import {
  clearPersistedSession,
  loadPersistedSession,
  savePersistedSession,
} from '@/services/storage/sessionStorage';
import type { AdminOverrideInput, PlayerProfile, ProfileUpdateInput, XpAwardResult } from '@/types';

/**
 * Offline Mock AuthenticationService supporting Guest, Google & Phone/OTP flows,
 * profile editing (Name, DP, DOB, Gender), and idempotent EXP progression.
 */
export class MockAuthenticationService implements AuthenticationService {
  private currentPlayer: PlayerProfile | null = null;
  private savedProfile: PlayerProfile | null = null;
  private processedXpKeys = new Set<string>();
  private listeners = new Set<(player: PlayerProfile | null) => void>();

  private emit(): void {
    const snap = this.currentPlayer ? { ...this.currentPlayer } : null;
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private buildBaseProfile(overrides: Partial<PlayerProfile>): PlayerProfile {
    const progress = computeLevelProgress(overrides.xp ?? 60);
    return {
      id: overrides.id ?? 'player-local-1',
      playerTag: overrides.playerTag ?? 'SPY-1001',
      displayName: overrides.displayName ?? 'Aarya',
      avatarId: overrides.avatarId ?? DEFAULT_AVATAR_ID,
      dpUri: overrides.dpUri ?? null,
      badgeId: overrides.badgeId ?? DEFAULT_BADGE_ID,
      rank: overrides.rank ?? 'Gold',
      rankPoints: overrides.rankPoints ?? 1620,
      xp: progress.totalXp,
      level: progress.level,
      dob: overrides.dob ?? DEFAULT_DOB,
      gender: overrides.gender ?? null,
      customGender: overrides.customGender ?? null,
      authProvider: overrides.authProvider ?? 'guest',
      email: overrides.email ?? null,
      phone: overrides.phone ?? null,
      profileComplete: Boolean(overrides.dob && overrides.gender),
      isGuest: overrides.isGuest ?? true,
    };
  }

  async signInGuest(preferredName?: string): Promise<PlayerProfile> {
    if (this.savedProfile) {
      this.currentPlayer = {
        ...this.savedProfile,
        authProvider: 'guest',
        isGuest: true,
      };
      void savePersistedSession(this.currentPlayer);
      this.emit();
      return { ...this.currentPlayer };
    }

    const cleanName = (preferredName ?? '').trim().slice(0, 16) || 'Guest';
    const profile = this.buildBaseProfile({
      displayName: cleanName,
      authProvider: 'guest',
      isGuest: true,
    });

    this.currentPlayer = profile;
    this.savedProfile = { ...profile };
    void savePersistedSession(profile);
    this.emit();
    return { ...profile };
  }

  async restoreSession(): Promise<PlayerProfile | null> {
    if (this.currentPlayer) {
      return { ...this.currentPlayer };
    }
    const persisted = await loadPersistedSession();
    if (!persisted) return null;
    this.currentPlayer = persisted;
    this.savedProfile = { ...persisted };
    this.emit();
    return { ...persisted };
  }

  async signInWithGoogle(): Promise<PlayerProfile> {
    const existing = this.savedProfile;
    const profile = this.buildBaseProfile({
      ...(existing ?? {}),
      id: existing?.id ?? 'player-google-1',
      playerTag: existing?.playerTag ?? 'SPY-4820',
      displayName: existing?.displayName ?? 'Aarya Sharma',
      email: 'aarya.demo@mastiroom.app',
      authProvider: 'google',
      isGuest: false,
      xp: existing?.xp ?? 120,
    });

    this.currentPlayer = profile;
    this.savedProfile = { ...profile };
    this.emit();
    return { ...profile };
  }

  async signInWithPhoneOtp(phone: string, otp: string): Promise<PlayerProfile> {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      throw new Error('Enter a valid 10–13 digit mobile number.');
    }
    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      throw new Error('Enter the 6-digit OTP (demo code: 123456).');
    }

    const existing = this.savedProfile;
    const formattedPhone = digits.length === 10 ? `+91 ${digits}` : `+${digits}`;
    const profile = this.buildBaseProfile({
      ...(existing ?? {}),
      id: existing?.id ?? 'player-phone-1',
      playerTag: existing?.playerTag ?? 'SPY-7391',
      displayName: existing?.displayName ?? 'MastiPlayer',
      phone: formattedPhone,
      authProvider: 'phone',
      isGuest: false,
      xp: existing?.xp ?? 90,
    });

    this.currentPlayer = profile;
    this.savedProfile = { ...profile };
    this.emit();
    return { ...profile };
  }

  getCurrentPlayer(): PlayerProfile | null {
    return this.currentPlayer ? { ...this.currentPlayer } : null;
  }

  subscribe(listener: (player: PlayerProfile | null) => void): () => void {
    this.listeners.add(listener);
    listener(this.getCurrentPlayer());
    return () => {
      this.listeners.delete(listener);
    };
  }

  async updateProfile(patch: ProfileUpdateInput): Promise<{
    ok: boolean;
    profile?: PlayerProfile;
    errorMessage?: string;
  }> {
    if (!this.currentPlayer) {
      await this.signInGuest();
    }

    const validation = validateProfileInput(patch);
    if (!validation.ok) {
      const firstError =
        validation.errors.displayName ??
        validation.errors.dob ??
        validation.errors.customGender ??
        'Please check your profile details.';
      return { ok: false, errorMessage: firstError };
    }

    const base = this.currentPlayer!;
    const nextDob = patch.dob !== undefined ? (patch.dob?.trim() || null) : base.dob;
    const nextGender = patch.gender !== undefined ? patch.gender : base.gender;
    const nextCustomGender =
      nextGender === 'custom'
        ? (patch.customGender !== undefined ? patch.customGender?.trim() || null : base.customGender)
        : null;

    const updated: PlayerProfile = {
      ...base,
      displayName:
        patch.displayName !== undefined ? patch.displayName.trim().slice(0, 16) : base.displayName,
      avatarId: patch.avatarId ?? base.avatarId,
      dpUri: patch.dpUri !== undefined ? patch.dpUri : base.dpUri,
      badgeId: patch.badgeId ?? base.badgeId,
      dob: nextDob,
      gender: nextGender,
      customGender: nextCustomGender,
      profileComplete: Boolean(nextDob && nextGender),
    };

    this.currentPlayer = updated;
    this.savedProfile = { ...updated };
    void savePersistedSession(updated);
    this.emit();
    return { ok: true, profile: { ...updated } };
  }

  /**
   * Authoritative EXP award with idempotency key & sanity cap so clients cannot
   * arbitrarily tamper with XP/Level.
   */
  async awardXp(
    idempotencyKey: string,
    amount: number,
    _reason: string,
  ): Promise<XpAwardResult> {
    if (!this.currentPlayer) {
      return {
        ok: false,
        xpAwarded: 0,
        leveledUp: false,
        previousLevel: 1,
        newLevel: 1,
        errorCode: 'NOT_AUTHENTICATED',
        errorMessage: 'Sign in before earning EXP.',
      };
    }

    if (!Number.isInteger(amount) || amount <= 0 || amount > XP_CONFIG.maxAwardPerEvent) {
      return {
        ok: false,
        xpAwarded: 0,
        leveledUp: false,
        previousLevel: this.currentPlayer.level,
        newLevel: this.currentPlayer.level,
        errorCode: 'INVALID_AMOUNT',
        errorMessage: `EXP award must be a whole number between 1 and ${XP_CONFIG.maxAwardPerEvent}.`,
      };
    }

    const cleanKey = idempotencyKey.trim();
    if (!cleanKey || this.processedXpKeys.has(cleanKey)) {
      return {
        ok: false,
        xpAwarded: 0,
        leveledUp: false,
        previousLevel: this.currentPlayer.level,
        newLevel: this.currentPlayer.level,
        errorCode: 'DUPLICATE_REQUEST',
        errorMessage: 'EXP for this event was already awarded.',
      };
    }

    this.processedXpKeys.add(cleanKey);

    const previousLevel = this.currentPlayer.level;
    const progress = computeLevelProgress(this.currentPlayer.xp + amount);
    const updated: PlayerProfile = {
      ...this.currentPlayer,
      xp: progress.totalXp,
      level: progress.level,
    };

    this.currentPlayer = updated;
    this.savedProfile = { ...updated };
    this.emit();

    return {
      ok: true,
      profile: { ...updated },
      xpAwarded: amount,
      leveledUp: progress.level > previousLevel,
      previousLevel,
      newLevel: progress.level,
    };
  }

  async adminOverrideProfile(
    patch: AdminOverrideInput,
    isAdminVerified: boolean,
  ): Promise<{ ok: boolean; profile?: PlayerProfile; errorMessage?: string }> {
    if (!isAdminVerified) {
      return { ok: false, errorMessage: 'Admin privileges required.' };
    }
    if (!this.currentPlayer) {
      return { ok: false, errorMessage: 'Sign in first.' };
    }
    const base = this.currentPlayer;
    const nextXp =
      patch.xp !== undefined ? Math.max(0, Math.floor(patch.xp)) : base.xp;
    const computedLevel = computeLevelProgress(nextXp).level;
    const updated: PlayerProfile = {
      ...base,
      xp: nextXp,
      level: patch.level !== undefined ? Math.max(1, Math.floor(patch.level)) : computedLevel,
      rank: patch.rank ?? base.rank,
      rankPoints:
        patch.rankPoints !== undefined
          ? Math.max(0, Math.floor(patch.rankPoints))
          : base.rankPoints,
      wins: patch.wins !== undefined ? Math.max(0, Math.floor(patch.wins)) : (base.wins ?? 0),
      matchesPlayed:
        patch.matchesPlayed !== undefined
          ? Math.max(0, Math.floor(patch.matchesPlayed))
          : (base.matchesPlayed ?? 0),
      lastAdminOverrideAt: Date.now(),
    };
    this.currentPlayer = updated;
    this.savedProfile = { ...updated };
    void savePersistedSession(updated);
    this.emit();
    return { ok: true, profile: { ...updated } };
  }

  /**
   * Mock hook point for image-picker DP upload.
   * Plug in `expo-image-picker` + Firebase Storage upload URL in production.
   */
  async pickAvatarImageHook(): Promise<{ ok: boolean; uri?: string; message: string }> {
    return {
      ok: false,
      message:
        'Custom photo upload connects to expo-image-picker + cloud storage in production. Pick any preset DP below for offline mock mode!',
    };
  }

  async deleteAccount(): Promise<{ ok: boolean; message: string }> {
    this.currentPlayer = null;
    this.savedProfile = null;
    this.processedXpKeys.clear();
    await clearPersistedSession();
    this.emit();
    return {
      ok: true,
      message: 'Your MastiRoom profile and local data have been deleted.',
    };
  }

  async signOut(): Promise<void> {
    this.currentPlayer = null;
    await clearPersistedSession();
    this.emit();
  }
}
