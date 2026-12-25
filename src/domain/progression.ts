import { sanitizePlayerName } from '@/security';
import type { ProfileUpdateInput, XpProgressSnapshot } from '@/types';

/** Default DOB selector value: January 1, 2000 (NO 18+ restriction/blocking). */
export const DEFAULT_DOB = '2000-01-01';

/**
 * Deterministic XP curve:
 * Lv 1 -> Lv 2: 100 XP
 * Lv 2 -> Lv 3: 160 XP
 * Lv 3 -> Lv 4: 220 XP
 * ... increasing linearly by +60 XP per level.
 */
export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 100 + (safeLevel - 1) * 60;
}

export function computeLevelProgress(totalXp: number): XpProgressSnapshot {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = safeXp;
  let needed = xpRequiredForLevel(level);

  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = xpRequiredForLevel(level);
  }

  return {
    level,
    totalXp: safeXp,
    xpIntoLevel: remaining,
    xpForNextLevel: needed,
    progressRatio: needed > 0 ? Math.min(1, remaining / needed) : 0,
  };
}

const DOB_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Computes integer age from a YYYY-MM-DD DOB string for PUBLIC display.
 * Exact DOB string remains strictly private and is never broadcast to other players.
 */
export function computeAgeFromDob(dob: string | null | undefined, now: Date = new Date()): number | null {
  if (!dob) return null;
  const match = DOB_REGEX.exec(dob.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  const validCalendarDate =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  if (!validCalendarDate) return null;

  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;
  return age;
}

export interface ProfileValidationResult {
  ok: boolean;
  errors: Partial<Record<'displayName' | 'dob' | 'customGender', string>>;
}

/**
 * Validates profile inputs.
 * DOB validation checks calendar validity and non-future year only (NO 18+ restriction).
 */
export function validateProfileInput(input: ProfileUpdateInput): ProfileValidationResult {
  const errors: ProfileValidationResult['errors'] = {};

  if (input.displayName !== undefined) {
    const check = sanitizePlayerName(input.displayName);
    if (!check.ok) {
      errors.displayName = check.reason ?? 'Name must be 2–16 characters.';
    }
  }

  if (input.dob !== undefined && input.dob !== null && input.dob.trim().length > 0) {
    const raw = input.dob.trim();
    const match = DOB_REGEX.exec(raw);
    if (!match) {
      errors.dob = 'Use YYYY-MM-DD format (e.g., 2000-01-01).';
    } else {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      const isValidCalendarDate =
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day;

      if (!isValidCalendarDate) {
        errors.dob = 'Enter a valid calendar date.';
      } else {
        const age = computeAgeFromDob(raw);
        if (age === null || age > 120) {
          errors.dob = 'Enter a realistic birth date (not in the future).';
        }
      }
    }
  }

  if (input.gender === 'custom') {
    const trimmedCustom = (input.customGender ?? '').trim();
    if (trimmedCustom.length < 2) {
      errors.customGender = 'Enter your gender label (2–20 chars).';
    } else if (trimmedCustom.length > 20) {
      errors.customGender = 'Keep custom gender under 20 characters.';
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
  };
}
