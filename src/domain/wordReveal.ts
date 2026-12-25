import type { PrivatePlayerState } from '@/types';

export interface WordRevealDisplay {
  /** Primary popup headline (e.g. "Your word is Coffee") */
  headline: string;
  /** Bold focal value displayed inside the word card */
  wordDisplay: string;
  /** True only in Wordless Spy when the player receives a blank card */
  isBlank: boolean;
  /** Privacy-safe hint text (never leaks Spy role) */
  helperText: string;
}

/**
 * Formats the centered quick-glance word popup payload from PrivatePlayerState.
 *
 * BLIND-SPY PRIVACY INVARIANT:
 * - Never inspects or reveals whether a player is the Spy.
 * - In normal "Who's the Spy", BOTH Civilians and the Spy receive their word
 *   normally and see identical copy: "Your word is <word>".
 * - In "Wordless Spy", Civilians see "Your word is <word>" while the Spy
 *   (whose `assignedWord` is `null`) sees BLANK with zero leaked word text.
 */
export function formatWordRevealText(
  privateState: PrivatePlayerState | null,
): WordRevealDisplay {
  if (!privateState) {
    return {
      headline: 'Assigning your word...',
      wordDisplay: '...',
      isBlank: false,
      helperText: 'Hold tight for a moment.',
    };
  }

  if (privateState.assignedWord === null) {
    return {
      headline: 'No word assigned',
      wordDisplay: 'BLANK',
      isBlank: true,
      helperText: 'Listen closely and blend in!',
    };
  }

  const word = privateState.assignedWord.trim();
  return {
    headline: `Your word is ${word}`,
    wordDisplay: word,
    isBlank: false,
    helperText: 'Keep this private — quick glance before speaking starts!',
  };
}
