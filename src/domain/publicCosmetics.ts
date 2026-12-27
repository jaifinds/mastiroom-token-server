import { COSMETIC_CATALOG } from '@/constants/economy';
import type { CoinWalletState, CosmeticKind } from '@/types/economy';

/**
 * Strictly safe, non-sensitive equipped showoff cosmetics mirrored onto
 * `public_profiles/{uid}` and room player projections so other players can
 * see your prestige flex without ever exposing balances, transactions,
 * idempotency keys, XP boosters, DOB, email, or phone.
 */
export interface PublicCosmeticShowcase {
  equippedFrameId?: string;
  equippedAvatarStyleId?: string;
  equippedNameStyleId?: string;
  equippedBannerId?: string;
  equippedTitleId?: string;
  equippedChatBubbleId?: string;
  equippedEntryEffectId?: string;
  equippedTrailId?: string;
}

const VALID_IDS_BY_KIND = new Map<CosmeticKind, Set<string>>();
for (const item of COSMETIC_CATALOG) {
  const existing = VALID_IDS_BY_KIND.get(item.kind) ?? new Set<string>();
  existing.add(item.id);
  VALID_IDS_BY_KIND.set(item.kind, existing);
}

function allowId(raw: unknown, kinds: readonly CosmeticKind[]): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  for (const kind of kinds) {
    if (VALID_IDS_BY_KIND.get(kind)?.has(trimmed)) return trimmed;
  }
  return undefined;
}

/**
 * Extract only safe equipped showcase IDs from an authoritative wallet.
 * Never includes private balances, ownership lists, boosters, or keys.
 */
export function buildPublicCosmeticsFromWallet(
  wallet: Pick<
    CoinWalletState,
    | 'equippedAvatarId'
    | 'equippedFrameId'
    | 'equippedNameStyleId'
    | 'equippedBannerId'
    | 'equippedTitleId'
    | 'equippedChatBubbleId'
    | 'equippedEntryEffectId'
    | 'equippedTrailId'
  >,
): PublicCosmeticShowcase {
  return sanitizePublicCosmetics({
    equippedFrameId: wallet.equippedFrameId,
    equippedAvatarStyleId: wallet.equippedAvatarId,
    equippedNameStyleId: wallet.equippedNameStyleId,
    equippedBannerId: wallet.equippedBannerId,
    equippedTitleId: wallet.equippedTitleId,
    equippedChatBubbleId: wallet.equippedChatBubbleId,
    equippedEntryEffectId: wallet.equippedEntryEffectId,
    equippedTrailId: wallet.equippedTrailId,
  });
}

/**
 * Validate arbitrary Firestore / network cosmetic metadata strictly against
 * known `COSMETIC_CATALOG` IDs so injected/unknown keys or strings are dropped.
 */
export function sanitizePublicCosmetics(raw: unknown): PublicCosmeticShowcase {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const src = raw as Record<string, unknown>;
  const out: PublicCosmeticShowcase = {};

  const frame = allowId(src.equippedFrameId, ['frame']);
  if (frame) out.equippedFrameId = frame;

  const avatarStyle = allowId(src.equippedAvatarStyleId, ['avatar', 'animated_avatar']);
  if (avatarStyle) out.equippedAvatarStyleId = avatarStyle;

  const nameStyle = allowId(src.equippedNameStyleId, ['name_style']);
  if (nameStyle) out.equippedNameStyleId = nameStyle;

  const banner = allowId(src.equippedBannerId, ['profile_banner']);
  if (banner) out.equippedBannerId = banner;

  const title = allowId(src.equippedTitleId, ['title']);
  if (title) out.equippedTitleId = title;

  const bubble = allowId(src.equippedChatBubbleId, ['chat_bubble']);
  if (bubble) out.equippedChatBubbleId = bubble;

  const entryFx = allowId(src.equippedEntryEffectId, ['entry_effect']);
  if (entryFx) out.equippedEntryEffectId = entryFx;

  const trail = allowId(src.equippedTrailId, ['footstep_trail']);
  if (trail) out.equippedTrailId = trail;

  return out;
}
