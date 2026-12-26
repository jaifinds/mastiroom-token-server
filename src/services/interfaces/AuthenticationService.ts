import type { AdminOverrideInput, PlayerProfile, ProfileUpdateInput, XpAwardResult } from '@/types';

/**
 * Contract for authentication, profile management & authoritative EXP progression
 * (Mock offline now -> Firebase Auth + Cloud Functions later).
 */
export interface AuthenticationService {
  signInGuest(preferredName?: string): Promise<PlayerProfile>;
  signInWithGoogle(): Promise<PlayerProfile>;
  signInWithPhoneOtp(phone: string, otp: string): Promise<PlayerProfile>;
  getCurrentPlayer(): PlayerProfile | null;
  getIdToken?(): Promise<string | null>;
  restoreSession?(): Promise<PlayerProfile | null>;
  subscribe(listener: (player: PlayerProfile | null) => void): () => void;
  updateProfile(patch: ProfileUpdateInput): Promise<{
    ok: boolean;
    profile?: PlayerProfile;
    errorMessage?: string;
  }>;
  awardXp(idempotencyKey: string, amount: number, reason: string): Promise<XpAwardResult>;
  adminOverrideProfile?(
    patch: AdminOverrideInput,
    isAdminVerified: boolean,
  ): Promise<{ ok: boolean; profile?: PlayerProfile; errorMessage?: string }>;
  pickAvatarImageHook(): Promise<{
    ok: boolean;
    uri?: string;
    message: string;
  }>;
  deleteAccount(): Promise<{ ok: boolean; message: string }>;
  signOut(): Promise<void>;
}
