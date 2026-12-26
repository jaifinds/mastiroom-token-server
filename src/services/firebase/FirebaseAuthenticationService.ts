import { DEFAULT_AVATAR_ID, DEFAULT_BADGE_ID, XP_CONFIG } from '@/constants';
import { DEFAULT_DOB, computeAgeFromDob, computeLevelProgress, validateProfileInput } from '@/domain';
import { stripDangerousKeys } from '@/security';
import type { AuthenticationService } from '@/services/interfaces';
import {
  clearPersistedSession,
  loadPersistedSession,
  savePersistedSession,
} from '@/services/storage/sessionStorage';
import type { AdminOverrideInput, PlayerProfile, ProfileUpdateInput, XpAwardResult } from '@/types';
import { clearBlockedUsersMemory, hydrateBlockedUsers } from './safetyService';
import type { FirebaseClientBundle } from './firebaseTypes';

/**
 * Production-ready Firebase Authentication + Cloud Firestore adapter.
 *
 * PRIVACY INVARIANT (mirrors firestore.rules):
 * - `public_profiles/{uid}` stores ONLY public fields (displayName, avatarId, dpUri,
 *   badgeId, rank, rankPoints, xp, level, gender, customGender, playerTag, computed age).
 *   NEVER writes exact `dob`, `email`, `phone`, or auth tokens here.
 * - `users_private/{uid}` stores exact `dob` (default `2000-01-01`, NO 18+ restriction),
 *   `email`, `phone`, and `processedXpKeys`.
 * - `deleteAccount()` deletes both Firestore documents and the Firebase Auth user.
 */
export class FirebaseAuthenticationService implements AuthenticationService {
  private readonly fb: FirebaseClientBundle;
  private readonly fallback: AuthenticationService;
  private readonly strictProduction: boolean;
  private currentPlayer: PlayerProfile | null = null;
  private processedXpKeys = new Set<string>();
  private listeners = new Set<(player: PlayerProfile | null) => void>();
  private googleTokenProvider: (() => Promise<string>) | null = null;

  constructor(
    firebase: FirebaseClientBundle,
    fallback: AuthenticationService,
    googleTokenProvider?: () => Promise<string>,
    strictProduction = false,
  ) {
    this.fb = firebase;
    this.fallback = fallback;
    this.googleTokenProvider = googleTokenProvider ?? null;
    this.strictProduction = strictProduction;
  }

  private emit(): void {
    const snap = this.currentPlayer ? { ...this.currentPlayer } : null;
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private buildPublicDoc(profile: PlayerProfile): Record<string, unknown> {
    return stripDangerousKeys({
      id: profile.id,
      playerTag: profile.playerTag,
      displayName: profile.displayName,
      avatarId: profile.avatarId,
      dpUri: profile.dpUri,
      badgeId: profile.badgeId,
      rank: profile.rank,
      rankPoints: profile.rankPoints,
      xp: profile.xp,
      level: profile.level,
      wins: profile.wins ?? 0,
      matchesPlayed: profile.matchesPlayed ?? 0,
      age: computeAgeFromDob(profile.dob),
      gender: profile.gender === 'custom' ? profile.customGender : profile.gender,
    });
  }

  private buildPrivateDoc(profile: PlayerProfile): Record<string, unknown> {
    return stripDangerousKeys({
      dob: profile.dob ?? DEFAULT_DOB,
      email: profile.email,
      phone: profile.phone,
      authProvider: profile.authProvider,
      isGuest: profile.isGuest,
      lastAdminOverrideAt: profile.lastAdminOverrideAt ?? null,
      processedXpKeys: Array.from(this.processedXpKeys).slice(-100),
    });
  }

  private async hydrateOrCreateProfile(
    uid: string,
    defaults: Partial<PlayerProfile>,
  ): Promise<PlayerProfile> {
    const [pubDoc, privDoc] = await Promise.all([
      this.fb.firestore.getDoc<Record<string, unknown>>(`public_profiles/${uid}`),
      this.fb.firestore.getDoc<Record<string, unknown>>(`users_private/${uid}`),
    ]);

    const xp = typeof pubDoc?.xp === 'number' ? pubDoc.xp : (defaults.xp ?? 0);
    const progress = computeLevelProgress(xp);
    const tagSuffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase().padStart(4, '0');

    const storedKeys = privDoc?.processedXpKeys;
    if (Array.isArray(storedKeys)) {
      for (const key of storedKeys) {
        if (typeof key === 'string') this.processedXpKeys.add(key);
      }
    }

    const dob = typeof privDoc?.dob === 'string' ? privDoc.dob : (defaults.dob ?? DEFAULT_DOB);
    const rawGender = typeof pubDoc?.gender === 'string' ? pubDoc.gender : null;
    const isStandardGender =
      rawGender === 'male' ||
      rawGender === 'female' ||
      rawGender === 'non_binary' ||
      rawGender === 'prefer_not_to_say';

    const profile: PlayerProfile = {
      id: uid,
      playerTag:
        typeof pubDoc?.playerTag === 'string' ? pubDoc.playerTag : `SPY-${tagSuffix}`,
      displayName:
        typeof pubDoc?.displayName === 'string'
          ? pubDoc.displayName
          : (defaults.displayName ?? 'MastiPlayer'),
      avatarId:
        typeof pubDoc?.avatarId === 'string' ? pubDoc.avatarId : DEFAULT_AVATAR_ID,
      dpUri: typeof pubDoc?.dpUri === 'string' ? pubDoc.dpUri : null,
      badgeId: typeof pubDoc?.badgeId === 'string' ? pubDoc.badgeId : DEFAULT_BADGE_ID,
      rank:
        typeof pubDoc?.rank === 'string'
          ? (pubDoc.rank as PlayerProfile['rank'])
          : 'Bronze',
      rankPoints: typeof pubDoc?.rankPoints === 'number' ? pubDoc.rankPoints : 0,
      xp: progress.totalXp,
      level: progress.level,
      wins: typeof pubDoc?.wins === 'number' ? pubDoc.wins : 0,
      matchesPlayed: typeof pubDoc?.matchesPlayed === 'number' ? pubDoc.matchesPlayed : 0,
      lastAdminOverrideAt:
        typeof privDoc?.lastAdminOverrideAt === 'number' ? privDoc.lastAdminOverrideAt : null,
      dob,
      gender: isStandardGender ? rawGender : rawGender ? 'custom' : null,
      customGender: isStandardGender ? null : rawGender,
      authProvider: defaults.authProvider ?? 'guest',
      email: typeof privDoc?.email === 'string' ? privDoc.email : (defaults.email ?? null),
      phone: typeof privDoc?.phone === 'string' ? privDoc.phone : (defaults.phone ?? null),
      profileComplete: Boolean(dob && rawGender),
      isGuest: defaults.isGuest ?? true,
    };

    await Promise.all([
      this.fb.firestore.setDoc(`public_profiles/${uid}`, this.buildPublicDoc(profile), true),
      this.fb.firestore.setDoc(`users_private/${uid}`, this.buildPrivateDoc(profile), true),
    ]);

    this.currentPlayer = profile;
    void savePersistedSession(profile);
    void hydrateBlockedUsers(profile.id);
    this.emit();
    return { ...profile };
  }

  async restoreSession(): Promise<PlayerProfile | null> {
    if (this.currentPlayer) {
      return { ...this.currentPlayer };
    }

    // Fast restore from AsyncStorage cache so app reopen stays signed in immediately.
    const cached = await loadPersistedSession();

    // Wait for Firebase Auth AsyncStorage hydration (authStateReady when available,
    // capped at 5s so slow cold starts like Samsung Galaxy M10s never prematurely log out).
    if (this.fb.auth.waitForAuthReady) {
      let waitTimer: ReturnType<typeof setTimeout> | null = null;
      try {
        await Promise.race([
          this.fb.auth.waitForAuthReady().catch(() => undefined),
          new Promise<void>((resolve) => {
            waitTimer = setTimeout(resolve, 5000);
          }),
        ]);
      } finally {
        if (waitTimer) clearTimeout(waitTimer);
      }
    }

    const fbUser = this.fb.auth.getCurrentUser();

    if (fbUser) {
      try {
        return await this.hydrateOrCreateProfile(fbUser.uid, {
          displayName: cached?.displayName ?? fbUser.displayName ?? 'Player',
          email: fbUser.email,
          authProvider: fbUser.isAnonymous ? 'guest' : 'google',
          isGuest: fbUser.isAnonymous,
          dob: cached?.dob ?? DEFAULT_DOB,
        });
      } catch {
        if (cached && cached.id === fbUser.uid) {
          this.currentPlayer = cached;
          this.emit();
          return { ...cached };
        }
      }
    }

    // Fallback wait for Firebase Auth's initial onAuthStateChanged callback
    if (this.fb.auth.onAuthStateChanged) {
      const resolvedUser = await new Promise<ReturnType<typeof this.fb.auth.getCurrentUser>>(
        (resolve) => {
          let done = false;
          const timer = setTimeout(() => {
            if (!done) {
              done = true;
              unsub();
              resolve(this.fb.auth.getCurrentUser());
            }
          }, 5000);
          const unsub = this.fb.auth.onAuthStateChanged!((u) => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              unsub();
              resolve(u);
            }
          });
        },
      );

      if (resolvedUser) {
        try {
          return await this.hydrateOrCreateProfile(resolvedUser.uid, {
            displayName: cached?.displayName ?? resolvedUser.displayName ?? 'Player',
            email: resolvedUser.email,
            authProvider: resolvedUser.isAnonymous ? 'guest' : 'google',
            isGuest: resolvedUser.isAnonymous,
            dob: cached?.dob ?? DEFAULT_DOB,
          });
        } catch {
          if (cached && cached.id === resolvedUser.uid) {
            this.currentPlayer = cached;
            this.emit();
            return { ...cached };
          }
        }
      }
    }

    return null;
  }

  async signInGuest(preferredName?: string): Promise<PlayerProfile> {
    try {
      const user = await this.fb.auth.signInAnonymously();
      return await this.hydrateOrCreateProfile(user.uid, {
        displayName: (preferredName ?? user.displayName ?? 'Guest').trim().slice(0, 16) || 'Guest',
        authProvider: 'guest',
        isGuest: true,
        dob: DEFAULT_DOB,
      });
    } catch (err) {
      if (this.strictProduction) {
        throw err instanceof Error
          ? err
          : new Error('Firebase anonymous sign-in failed. Check network and Firebase Auth config.');
      }
      const fb = await this.fallback.signInGuest(preferredName);
      this.currentPlayer = fb;
      this.emit();
      return fb;
    }
  }

  async signInWithGoogle(): Promise<PlayerProfile> {
    if (!this.googleTokenProvider) {
      throw new Error(
        'Google Sign-In requires a native ID token provider (@react-native-google-signin/google-signin) configured in bootstrapProduction.ts.',
      );
    }
    const idToken = await this.googleTokenProvider();
    const user = await this.fb.auth.signInWithGoogleIdToken(idToken);
    return this.hydrateOrCreateProfile(user.uid, {
      displayName: (user.displayName ?? 'Player').trim().slice(0, 16),
      email: user.email,
      authProvider: 'google',
      isGuest: false,
      dob: DEFAULT_DOB,
    });
  }

  async signInWithPhoneOtp(phone: string, otp: string): Promise<PlayerProfile> {
    if (this.strictProduction) {
      throw new Error(
        'Phone/OTP login is not enabled on this Spark build. Use Guest or Google Sign-In.',
      );
    }
    const profile = await this.fallback.signInWithPhoneOtp(phone, otp);
    this.currentPlayer = profile;
    this.emit();
    return profile;
  }

  getCurrentPlayer(): PlayerProfile | null {
    return this.currentPlayer ? { ...this.currentPlayer } : null;
  }

  async getIdToken(): Promise<string | null> {
    try {
      return await this.fb.auth.getIdToken();
    } catch {
      return null;
    }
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
      return { ok: false, errorMessage: 'Sign in before updating your profile.' };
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

    const base = this.currentPlayer;
    const nextDob =
      patch.dob !== undefined ? (patch.dob?.trim() || DEFAULT_DOB) : (base.dob ?? DEFAULT_DOB);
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

    await Promise.all([
      this.fb.firestore.setDoc(`public_profiles/${updated.id}`, this.buildPublicDoc(updated), true),
      this.fb.firestore.setDoc(`users_private/${updated.id}`, this.buildPrivateDoc(updated), true),
    ]);

    this.currentPlayer = updated;
    void savePersistedSession(updated);
    this.emit();
    return { ok: true, profile: { ...updated } };
  }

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
        errorMessage: `EXP must be between 1 and ${XP_CONFIG.maxAwardPerEvent}.`,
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

    await Promise.all([
      this.fb.firestore.setDoc(`public_profiles/${updated.id}`, this.buildPublicDoc(updated), true),
      this.fb.firestore.setDoc(`users_private/${updated.id}`, this.buildPrivateDoc(updated), true),
    ]);

    this.currentPlayer = updated;
    void savePersistedSession(updated);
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
    const overrideTs = Date.now();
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
      lastAdminOverrideAt: overrideTs,
    };

    await Promise.all([
      this.fb.firestore.setDoc(`public_profiles/${updated.id}`, this.buildPublicDoc(updated), true),
      this.fb.firestore.setDoc(
        `users_private/${updated.id}`,
        {
          ...this.buildPrivateDoc(updated),
          lastAdminOverrideAt: overrideTs,
        },
        true,
      ),
    ]);

    this.currentPlayer = updated;
    void savePersistedSession(updated);
    this.emit();
    return { ok: true, profile: { ...updated } };
  }

  async pickAvatarImageHook(): Promise<{ ok: boolean; uri?: string; message: string }> {
    return this.fallback.pickAvatarImageHook();
  }

  async deleteAccount(): Promise<{ ok: boolean; message: string }> {
    const uid = this.currentPlayer?.id;
    try {
      if (uid) {
        // Delete owner subcollections (Firestore does not cascade-delete subcollections)
        const [friends, blocked, invites] = await Promise.allSettled([
          this.fb.firestore.queryCollection(`users_private/${uid}/friends`),
          this.fb.firestore.queryCollection(`users_private/${uid}/blocked`),
          this.fb.firestore.queryCollection(`users_private/${uid}/invites`),
        ]);
        const subDeletes: Array<Promise<void>> = [];
        if (friends.status === 'fulfilled') {
          for (const d of friends.value) {
            subDeletes.push(this.fb.firestore.deleteDoc(`users_private/${uid}/friends/${d.id}`));
          }
        }
        if (blocked.status === 'fulfilled') {
          for (const d of blocked.value) {
            subDeletes.push(this.fb.firestore.deleteDoc(`users_private/${uid}/blocked/${d.id}`));
          }
        }
        if (invites.status === 'fulfilled') {
          for (const d of invites.value) {
            subDeletes.push(this.fb.firestore.deleteDoc(`users_private/${uid}/invites/${d.id}`));
          }
        }
        await Promise.allSettled(subDeletes);
        await Promise.allSettled([
          this.fb.firestore.deleteDoc(`public_profiles/${uid}`),
          this.fb.firestore.deleteDoc(`users_private/${uid}`),
        ]);
        await this.fb.auth.deleteCurrentUser();
      }
      this.currentPlayer = null;
      this.processedXpKeys.clear();
      clearBlockedUsersMemory();
      await clearPersistedSession();
      this.emit();
      return { ok: true, message: 'Account and profile data permanently deleted.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/requires-recent-login/i.test(msg)) {
        return {
          ok: false,
          message:
            'For security, please sign out, sign back in, and tap Delete Account again.',
        };
      }
      return {
        ok: false,
        message: 'Could not complete account deletion. Check your connection or email support.',
      };
    }
  }

  async signOut(): Promise<void> {
    await this.fb.auth.signOut();
    this.currentPlayer = null;
    clearBlockedUsersMemory();
    await clearPersistedSession();
    this.emit();
  }
}
