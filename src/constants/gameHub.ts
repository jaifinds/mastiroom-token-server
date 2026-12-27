import type { StakeTier } from '@/types';

export type HomeGameId = 'tricksters_cafe' | 'whos_the_spy';

export interface HomeGameEntry {
  id: HomeGameId;
  title: string;
  subtitle: string;
  badge: string;
}

/**
 * STRICT HOME HUB CONFIG: Only 2 main games shown on Home Screen.
 * - Tricksters Cafe (4-player bluffing card game)
 * - Who's The Spy (opens Word/Wordless + Unranked/Ranked sub-selector)
 */
export const HOME_MAIN_GAMES: readonly HomeGameEntry[] = [
  {
    id: 'tricksters_cafe',
    title: 'Tricksters Cafe',
    subtitle: '4-player Sun / Moon / Star bluff table',
    badge: '4-PLAYER CARDS',
  },
  {
    id: 'whos_the_spy',
    title: "Who's The Spy",
    subtitle: 'Word & Wordless • Unranked & Ranked',
    badge: 'LIVE VOICE • 3–6',
  },
] as const;

export const SPY_VARIANT_OPTIONS = [
  {
    id: 'word' as const,
    isWordlessSpy: false,
    title: 'Word Mode',
    subtitle: 'Spy receives a closely related word',
  },
  {
    id: 'wordless' as const,
    isWordlessSpy: true,
    title: 'Wordless Mode',
    subtitle: 'Spy receives no word (blank card)',
  },
] as const;

export const SPY_QUEUE_OPTIONS: ReadonlyArray<{
  id: StakeTier;
  label: 'Unranked' | 'Ranked';
  subtitle: string;
}> = [
  {
    id: 'classic',
    label: 'Unranked',
    subtitle: 'Casual • 5 Coins entry • Win 2x',
  },
  {
    id: 'ranked',
    label: 'Ranked',
    subtitle: 'Competitive • 10 Coins entry • Win 2x + RP',
  },
] as const;

export const HIDE_AND_SEEK_HUB_ENTRY = {
  id: 'hide_and_seek' as const,
  title: 'Hide and Seek',
  subtitle: '3D Hospital Prop Hunt • 3–8 players',
  badge: '3D LANDSCAPE',
} as const;

export const GUESS_DRAWING_HUB_ENTRY = {
  id: 'guess_drawing' as const,
  title: 'Guess My Drawing',
  subtitle: 'Draw & Guess • 2–6 players • Chat',
  badge: 'PORTRAIT • NO MIC',
} as const;

export const ALL_HUB_GAMES = [
  HOME_MAIN_GAMES[0],
  HIDE_AND_SEEK_HUB_ENTRY,
  GUESS_DRAWING_HUB_ENTRY,
  HOME_MAIN_GAMES[1],
] as const;
