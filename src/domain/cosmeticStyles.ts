/**
 * Pure cosmetic style lookups for Gold-sink items (zero RN / native imports,
 * unit-testable directly in Jest).
 */

export const NAME_STYLE_COLORS: Record<string, { color: string; label: string }> = {
  'ns-default': { color: '#FFFFFF', label: 'Classic White' },
  'ns-cyan': { color: '#38BDF8', label: 'Ice Cyan' },
  'ns-emerald': { color: '#34D399', label: 'Mint Legend' },
  'ns-rose': { color: '#FB7185', label: 'Neon Rose' },
  'ns-gold': { color: '#FDE047', label: 'Royal Gold' },
};

export const PROFILE_BANNER_GRADIENTS: Record<string, readonly [string, string]> = {
  'bn-default': ['#F0F6FF', '#DBEAFE'],
  'bn-sunset': ['#F97316', '#DB2777'],
  'bn-midnight': ['#0F172A', '#312E81'],
  'bn-gold': ['#78350F', '#D97706'],
};

export const TITLE_LABELS: Record<string, { text: string; bg: string; fg: string } | null> = {
  'tt-none': null,
  'tt-mvp': { text: 'MVP', bg: '#0EA5E9', fg: '#FFFFFF' },
  'tt-trickster': { text: 'TRICKSTER', bg: '#A855F7', fg: '#FFFFFF' },
  'tt-phantom': { text: 'PHANTOM', bg: '#1E293B', fg: '#38BDF8' },
  'tt-king': { text: 'KING', bg: '#F59E0B', fg: '#451A03' },
};

export const CHAT_BUBBLE_STYLES: Record<
  string,
  { bg: string; border: string; textColor: string } | null
> = {
  'cb-default': null,
  'cb-neon': { bg: 'rgba(14,165,233,0.22)', border: '#38BDF8', textColor: '#E0F2FE' },
  'cb-crimson': { bg: 'rgba(225,29,72,0.22)', border: '#FB7185', textColor: '#FFE4E6' },
  'cb-gold': { bg: 'rgba(245,158,11,0.22)', border: '#FDE047', textColor: '#FEF9C3' },
};

export const EMOJI_PACK_ITEMS: Record<string, readonly string[]> = {
  'ep-starter': ['😂', '🤔', '🔥', '👏', '😱', '🎯'],
  'ep-hype': ['🚀', '💎', '⚡', '🤯', '💯', '🙌'],
  'ep-royal': ['👑', '🏆', '🎭', '🌟', '🕵️', '😎'],
};

export const TRAIL_COLOR_HEX: Record<string, number> = {
  'tr-dust': 0xffffff,
  'tr-spark': 0xfde047,
  'tr-frost': 0x38bdf8,
  'tr-flame': 0xf97316,
};

export function resolveNameStyleColor(id?: string): string {
  return (id && NAME_STYLE_COLORS[id]?.color) || '#FFFFFF';
}

export function resolveProfileBannerGradient(id?: string): readonly [string, string] {
  return (id && PROFILE_BANNER_GRADIENTS[id]) || PROFILE_BANNER_GRADIENTS['bn-default'];
}

export function resolveTitleTag(
  id?: string,
): { text: string; bg: string; fg: string } | null {
  if (!id || !(id in TITLE_LABELS)) return null;
  return TITLE_LABELS[id];
}

export function resolveChatBubbleStyle(
  id?: string,
): { bg: string; border: string; textColor: string } | null {
  if (!id || !(id in CHAT_BUBBLE_STYLES)) return null;
  return CHAT_BUBBLE_STYLES[id];
}

export function resolveUnlockedEmojis(ownedPackIds?: readonly string[]): string[] {
  const packs = ownedPackIds && ownedPackIds.length > 0 ? ownedPackIds : ['ep-starter'];
  const out = new Set<string>(EMOJI_PACK_ITEMS['ep-starter']);
  for (const pid of packs) {
    const items = EMOJI_PACK_ITEMS[pid];
    if (items) {
      for (const e of items) out.add(e);
    }
  }
  return Array.from(out);
}

export function resolveTrailColorHex(id?: string): number {
  return (id && TRAIL_COLOR_HEX[id]) || TRAIL_COLOR_HEX['tr-dust'];
}
