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
