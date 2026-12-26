/**
 * Centralized input sanitizer for SpyVoice.
 * Blocks XSS/HTML/script tags, SQL-like injection patterns, prototype pollution
 * keys, null bytes, control characters, and oversized strings.
 */

import { checkProfanity } from './profanityFilter';

const PROTOTYPE_POLLUTION_TOKENS = new Set(['__proto__', 'constructor', 'prototype']);
const HTML_SCRIPT_TAG_REGEX = /<script\b[^>]*>[\s\S]*?<\/script>|<[^>]+>/gi;
const SQL_PATTERN_REGEX =
  /(\b(union\s+select|drop\s+table|delete\s+from|insert\s+into|alter\s+table|exec\s*\(|xp_cmdshell)\b|--|;\/\*|\*\/)/gi;
const EVENT_HANDLER_REGEX = /\bon\w+\s*=/gi;
const JS_URI_REGEX = /\b(javascript|vbscript|data):/gi;

function stripControlChars(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += raw[i];
    }
  }
  return out;
}

export const INPUT_LIMITS = {
  chatMaxLength: 120,
  playerNameMin: 2,
  playerNameMax: 16,
  wordMin: 2,
  wordMax: 30,
  roomCodeMin: 4,
  roomCodeMax: 6,
} as const;

export function isPrototypePollutionKey(value: string): boolean {
  return PROTOTYPE_POLLUTION_TOKENS.has(value.trim().toLowerCase());
}

/**
 * Strips null bytes, ASCII control chars, HTML/script tags, JS URIs, and event handlers.
 */
export function sanitizePlainText(raw: string, maxLength: number): string {
  const withoutNullOrCtrl = stripControlChars(raw);
  const withoutScripts = withoutNullOrCtrl.replace(HTML_SCRIPT_TAG_REGEX, '');
  const withoutUris = withoutScripts.replace(JS_URI_REGEX, '');
  const withoutHandlers = withoutUris.replace(EVENT_HANDLER_REGEX, '');
  const collapsed = withoutHandlers.replace(/\s+/g, ' ').trim();
  if (isPrototypePollutionKey(collapsed)) {
    return '';
  }
  return collapsed.slice(0, maxLength);
}

export interface SanitizeResult {
  ok: boolean;
  value: string;
  reason?: string;
}

export function sanitizeChatMessage(raw: string): SanitizeResult {
  const rawLower = raw.toLowerCase();
  if (raw.includes('\0')) {
    return { ok: false, value: '', reason: 'Invalid characters removed.' };
  }
  if (HTML_SCRIPT_TAG_REGEX.test(raw) || JS_URI_REGEX.test(rawLower)) {
    // Reset lastIndex after global regex test
    HTML_SCRIPT_TAG_REGEX.lastIndex = 0;
    JS_URI_REGEX.lastIndex = 0;
    return { ok: false, value: '', reason: 'HTML, scripts, and links are blocked in chat.' };
  }
  HTML_SCRIPT_TAG_REGEX.lastIndex = 0;
  JS_URI_REGEX.lastIndex = 0;

  if (SQL_PATTERN_REGEX.test(raw)) {
    SQL_PATTERN_REGEX.lastIndex = 0;
    return { ok: false, value: '', reason: 'Message contains disallowed pattern.' };
  }
  SQL_PATTERN_REGEX.lastIndex = 0;

  const cleaned = sanitizePlainText(raw, INPUT_LIMITS.chatMaxLength);
  if (cleaned.length === 0) {
    return { ok: false, value: '', reason: 'Message cannot be empty.' };
  }
  if (isPrototypePollutionKey(cleaned)) {
    return { ok: false, value: '', reason: 'Reserved keyword not allowed.' };
  }
  const safety = checkProfanity(cleaned);
  if (!safety.ok) {
    return { ok: false, value: '', reason: safety.reason };
  }
  return { ok: true, value: cleaned };
}

export function sanitizePlayerName(raw: string): SanitizeResult {
  const cleaned = sanitizePlainText(raw, INPUT_LIMITS.playerNameMax);
  if (cleaned.length < INPUT_LIMITS.playerNameMin) {
    return {
      ok: false,
      value: cleaned,
      reason: `Name must be ${INPUT_LIMITS.playerNameMin}–${INPUT_LIMITS.playerNameMax} characters.`,
    };
  }
  if (isPrototypePollutionKey(cleaned)) {
    return { ok: false, value: '', reason: 'That name is reserved.' };
  }
  const safety = checkProfanity(cleaned);
  if (!safety.ok) {
    return { ok: false, value: cleaned, reason: 'Choose a respectful player name.' };
  }
  return { ok: true, value: cleaned };
}

export function sanitizeRoomCode(raw: string): SanitizeResult {
  const cleaned = stripControlChars(raw)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, INPUT_LIMITS.roomCodeMax);

  if (cleaned.length < INPUT_LIMITS.roomCodeMin) {
    return {
      ok: false,
      value: cleaned,
      reason: `Room code must be ${INPUT_LIMITS.roomCodeMin}–${INPUT_LIMITS.roomCodeMax} letters or numbers.`,
    };
  }
  return { ok: true, value: cleaned };
}

/**
 * Validates and sanitizes custom SpyVoice words (2–30 chars).
 * Supports real-world multi-word entries like "Burj Khalifa" or "Masala Chai".
 */
export function sanitizeSubmittedWord(raw: string): SanitizeResult {
  if (raw.includes('\0')) {
    return { ok: false, value: '', reason: 'Control characters are not allowed.' };
  }
  if (HTML_SCRIPT_TAG_REGEX.test(raw) || JS_URI_REGEX.test(raw)) {
    HTML_SCRIPT_TAG_REGEX.lastIndex = 0;
    JS_URI_REGEX.lastIndex = 0;
    return { ok: false, value: '', reason: 'Plain text only — HTML and script tags are blocked.' };
  }
  HTML_SCRIPT_TAG_REGEX.lastIndex = 0;
  JS_URI_REGEX.lastIndex = 0;

  if (SQL_PATTERN_REGEX.test(raw)) {
    SQL_PATTERN_REGEX.lastIndex = 0;
    return { ok: false, value: '', reason: 'Disallowed characters or SQL-like pattern detected.' };
  }
  SQL_PATTERN_REGEX.lastIndex = 0;

  const cleaned = stripControlChars(raw)
    .replace(/[<>[\]{}\\`;]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (isPrototypePollutionKey(cleaned)) {
    return { ok: false, value: '', reason: 'Reserved keyword is not allowed.' };
  }
  if (cleaned.length < INPUT_LIMITS.wordMin) {
    return {
      ok: false,
      value: cleaned,
      reason: `Words must be at least ${INPUT_LIMITS.wordMin} characters.`,
    };
  }
  if (cleaned.length > INPUT_LIMITS.wordMax) {
    return {
      ok: false,
      value: cleaned,
      reason: `Words must be ${INPUT_LIMITS.wordMax} characters or fewer.`,
    };
  }
  const safety = checkProfanity(cleaned);
  if (!safety.ok) {
    return { ok: false, value: cleaned, reason: 'Words must follow community guidelines.' };
  }
  return { ok: true, value: cleaned };
}

/**
 * Strips prototype pollution keys when merging untrusted plain objects.
 */
export function stripDangerousKeys<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const safe: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [key, value] of Object.entries(obj)) {
    if (!isPrototypePollutionKey(key)) {
      safe[key] = value;
    }
  }
  return safe;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface SecretWordLeakCheck {
  blocked: boolean;
  matchedWord?: string;
}

/**
 * Checks whether an outgoing chat message contains the player's assigned secret word
 * or multi-word phrase (case-insensitive, word-boundary safe).
 * - Prevents accidental or intentional word leaks in active match chat.
 * - Allows unrelated words, substrings like "tea" inside "team", and Wordless Spy blank cards (`null`).
 */
export function checkChatLeaksSecretWord(
  message: string,
  assignedWord: string | null | undefined,
): SecretWordLeakCheck {
  if (!assignedWord) {
    return { blocked: false };
  }
  const normalizedTarget = assignedWord.trim().replace(/\s+/g, ' ');
  if (normalizedTarget.length < 2) {
    return { blocked: false };
  }

  // Allow flexible whitespace between words in multi-word phrases (e.g. "Burj   Khalifa")
  const phrasePattern = normalizedTarget
    .split(' ')
    .map((part) => escapeRegExp(part))
    .join('\\s+');

  // Non-alphanumeric boundaries so punctuation ("coffee!", "coffee?") triggers a block
  // while unrelated words ("team" vs "tea") are not falsely flagged.
  const regex = new RegExp(`(^|[^a-zA-Z0-9])${phrasePattern}($|[^a-zA-Z0-9])`, 'i');
  if (regex.test(message)) {
    return { blocked: true, matchedWord: normalizedTarget };
  }
  return { blocked: false };
}
