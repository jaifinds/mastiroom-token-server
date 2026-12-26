/**
 * Lightweight English + Hinglish profanity / harassment filter for UGC safety
 * (chat, player names, hangout titles, and submitted words).
 * Play Store UGC policy requires active prevention of abusive content.
 */

const BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'slut',
  'whore',
  'nigger',
  'faggot',
  'rape',
  'kill yourself',
  'kys',
  'madarchod',
  'behenchod',
  'bhenchod',
  'bhosdike',
  'chutiya',
  'gandu',
  'harami',
  'randi',
  'lodu',
];

function normalizeForFilter(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ProfanityCheckResult {
  ok: boolean;
  reason?: string;
}

export function checkProfanity(raw: string): ProfanityCheckResult {
  const normalized = normalizeForFilter(raw);
  if (!normalized) return { ok: true };

  for (const term of BLOCKED_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i');
    if (regex.test(normalized)) {
      return {
        ok: false,
        reason: 'Message blocked by community safety filter. Keep it respectful!',
      };
    }
  }
  return { ok: true };
}
