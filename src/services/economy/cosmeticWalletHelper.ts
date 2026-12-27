import {
  DEFAULT_AVATAR_ID,
  DEFAULT_BADGE_ID,
  DEFAULT_BANNER_ID,
  DEFAULT_CHAT_BUBBLE_ID,
  DEFAULT_EMOJI_PACK_ID,
  DEFAULT_ENTRY_EFFECT_ID,
  DEFAULT_FRAME_ID,
  DEFAULT_NAME_STYLE_ID,
  DEFAULT_TITLE_ID,
  DEFAULT_TRAIL_ID,
} from '@/constants/economy';
import type { CoinWalletState, CosmeticItem } from '@/types/economy';

export function buildDefaultWalletExtensions(): Pick<
  CoinWalletState,
  | 'ownedFrameIds'
  | 'ownedEntryEffectIds'
  | 'ownedNameStyleIds'
  | 'ownedBannerIds'
  | 'ownedTitleIds'
  | 'ownedChatBubbleIds'
  | 'ownedEmojiPackIds'
  | 'ownedTrailIds'
  | 'equippedFrameId'
  | 'equippedEntryEffectId'
  | 'equippedNameStyleId'
  | 'equippedBannerId'
  | 'equippedTitleId'
  | 'equippedChatBubbleId'
  | 'equippedTrailId'
  | 'doubleXpMatchesLeft'
  | 'customDpUnlocked'
  | 'customDpUri'
> {
  return {
    ownedFrameIds: [DEFAULT_FRAME_ID],
    ownedEntryEffectIds: [DEFAULT_ENTRY_EFFECT_ID],
    ownedNameStyleIds: [DEFAULT_NAME_STYLE_ID],
    ownedBannerIds: [DEFAULT_BANNER_ID],
    ownedTitleIds: [DEFAULT_TITLE_ID],
    ownedChatBubbleIds: [DEFAULT_CHAT_BUBBLE_ID],
    ownedEmojiPackIds: [DEFAULT_EMOJI_PACK_ID],
    ownedTrailIds: [DEFAULT_TRAIL_ID],
    equippedFrameId: DEFAULT_FRAME_ID,
    equippedEntryEffectId: DEFAULT_ENTRY_EFFECT_ID,
    equippedNameStyleId: DEFAULT_NAME_STYLE_ID,
    equippedBannerId: DEFAULT_BANNER_ID,
    equippedTitleId: DEFAULT_TITLE_ID,
    equippedChatBubbleId: DEFAULT_CHAT_BUBBLE_ID,
    equippedTrailId: DEFAULT_TRAIL_ID,
    doubleXpMatchesLeft: 0,
    customDpUnlocked: false,
    customDpUri: null,
  };
}

export function cloneWalletSafely(w: CoinWalletState): CoinWalletState {
  return {
    ...w,
    ownedAvatarIds: [...(w.ownedAvatarIds ?? [DEFAULT_AVATAR_ID, 'av-mint'])],
    ownedBadgeIds: [...(w.ownedBadgeIds ?? [DEFAULT_BADGE_ID])],
    ownedFrameIds: [...(w.ownedFrameIds ?? [DEFAULT_FRAME_ID])],
    ownedEntryEffectIds: [...(w.ownedEntryEffectIds ?? [DEFAULT_ENTRY_EFFECT_ID])],
    ownedNameStyleIds: [...(w.ownedNameStyleIds ?? [DEFAULT_NAME_STYLE_ID])],
    ownedBannerIds: [...(w.ownedBannerIds ?? [DEFAULT_BANNER_ID])],
    ownedTitleIds: [...(w.ownedTitleIds ?? [DEFAULT_TITLE_ID])],
    ownedChatBubbleIds: [...(w.ownedChatBubbleIds ?? [DEFAULT_CHAT_BUBBLE_ID])],
    ownedEmojiPackIds: [...(w.ownedEmojiPackIds ?? [DEFAULT_EMOJI_PACK_ID])],
    ownedTrailIds: [...(w.ownedTrailIds ?? [DEFAULT_TRAIL_ID])],
    equippedFrameId: w.equippedFrameId ?? DEFAULT_FRAME_ID,
    equippedEntryEffectId: w.equippedEntryEffectId ?? DEFAULT_ENTRY_EFFECT_ID,
    equippedNameStyleId: w.equippedNameStyleId ?? DEFAULT_NAME_STYLE_ID,
    equippedBannerId: w.equippedBannerId ?? DEFAULT_BANNER_ID,
    equippedTitleId: w.equippedTitleId ?? DEFAULT_TITLE_ID,
    equippedChatBubbleId: w.equippedChatBubbleId ?? DEFAULT_CHAT_BUBBLE_ID,
    equippedTrailId: w.equippedTrailId ?? DEFAULT_TRAIL_ID,
    doubleXpMatchesLeft: Math.max(0, Math.floor(w.doubleXpMatchesLeft ?? 0)),
    customDpUnlocked: Boolean(w.customDpUnlocked),
    customDpUri: typeof w.customDpUri === 'string' ? w.customDpUri : null,
    transactions: (w.transactions ?? []).slice(0, 30).map((t) => ({ ...t })),
  };
}

export function isCosmeticOwned(wallet: CoinWalletState, item: CosmeticItem): boolean {
  switch (item.kind) {
    case 'avatar':
    case 'animated_avatar':
      return wallet.ownedAvatarIds.includes(item.id);
    case 'badge':
      return wallet.ownedBadgeIds.includes(item.id);
    case 'frame':
      return (wallet.ownedFrameIds ?? [DEFAULT_FRAME_ID]).includes(item.id);
    case 'entry_effect':
      return (wallet.ownedEntryEffectIds ?? [DEFAULT_ENTRY_EFFECT_ID]).includes(item.id);
    case 'name_style':
      return (wallet.ownedNameStyleIds ?? [DEFAULT_NAME_STYLE_ID]).includes(item.id);
    case 'profile_banner':
      return (wallet.ownedBannerIds ?? [DEFAULT_BANNER_ID]).includes(item.id);
    case 'title':
      return (wallet.ownedTitleIds ?? [DEFAULT_TITLE_ID]).includes(item.id);
    case 'chat_bubble':
      return (wallet.ownedChatBubbleIds ?? [DEFAULT_CHAT_BUBBLE_ID]).includes(item.id);
    case 'emoji_pack':
      return (wallet.ownedEmojiPackIds ?? [DEFAULT_EMOJI_PACK_ID]).includes(item.id);
    case 'footstep_trail':
      return (wallet.ownedTrailIds ?? [DEFAULT_TRAIL_ID]).includes(item.id);
  }
}

export function isCosmeticEquipped(wallet: CoinWalletState, item: CosmeticItem): boolean {
  switch (item.kind) {
    case 'avatar':
    case 'animated_avatar':
      return wallet.equippedAvatarId === item.id;
    case 'badge':
      return wallet.equippedBadgeId === item.id;
    case 'frame':
      return (wallet.equippedFrameId ?? DEFAULT_FRAME_ID) === item.id;
    case 'entry_effect':
      return (wallet.equippedEntryEffectId ?? DEFAULT_ENTRY_EFFECT_ID) === item.id;
    case 'name_style':
      return (wallet.equippedNameStyleId ?? DEFAULT_NAME_STYLE_ID) === item.id;
    case 'profile_banner':
      return (wallet.equippedBannerId ?? DEFAULT_BANNER_ID) === item.id;
    case 'title':
      return (wallet.equippedTitleId ?? DEFAULT_TITLE_ID) === item.id;
    case 'chat_bubble':
      return (wallet.equippedChatBubbleId ?? DEFAULT_CHAT_BUBBLE_ID) === item.id;
    case 'emoji_pack':
      return (wallet.ownedEmojiPackIds ?? [DEFAULT_EMOJI_PACK_ID]).includes(item.id);
    case 'footstep_trail':
      return (wallet.equippedTrailId ?? DEFAULT_TRAIL_ID) === item.id;
  }
}

export function applyCosmeticUnlock(wallet: CoinWalletState, item: CosmeticItem): CoinWalletState {
  const next = cloneWalletSafely(wallet);
  switch (item.kind) {
    case 'avatar':
    case 'animated_avatar':
      next.ownedAvatarIds = [...next.ownedAvatarIds, item.id];
      next.equippedAvatarId = item.id;
      break;
    case 'badge':
      next.ownedBadgeIds = [...next.ownedBadgeIds, item.id];
      next.equippedBadgeId = item.id;
      break;
    case 'frame':
      next.ownedFrameIds = [...(next.ownedFrameIds ?? []), item.id];
      next.equippedFrameId = item.id;
      break;
    case 'entry_effect':
      next.ownedEntryEffectIds = [...(next.ownedEntryEffectIds ?? []), item.id];
      next.equippedEntryEffectId = item.id;
      break;
    case 'name_style':
      next.ownedNameStyleIds = [...(next.ownedNameStyleIds ?? []), item.id];
      next.equippedNameStyleId = item.id;
      break;
    case 'profile_banner':
      next.ownedBannerIds = [...(next.ownedBannerIds ?? []), item.id];
      next.equippedBannerId = item.id;
      break;
    case 'title':
      next.ownedTitleIds = [...(next.ownedTitleIds ?? []), item.id];
      next.equippedTitleId = item.id;
      break;
    case 'chat_bubble':
      next.ownedChatBubbleIds = [...(next.ownedChatBubbleIds ?? []), item.id];
      next.equippedChatBubbleId = item.id;
      break;
    case 'emoji_pack':
      next.ownedEmojiPackIds = [...(next.ownedEmojiPackIds ?? []), item.id];
      break;
    case 'footstep_trail':
      next.ownedTrailIds = [...(next.ownedTrailIds ?? []), item.id];
      next.equippedTrailId = item.id;
      break;
  }
  return next;
}

export function applyCosmeticEquip(wallet: CoinWalletState, item: CosmeticItem): CoinWalletState {
  const next = cloneWalletSafely(wallet);
  switch (item.kind) {
    case 'avatar':
    case 'animated_avatar':
      next.equippedAvatarId = item.id;
      break;
    case 'badge':
      next.equippedBadgeId = item.id;
      break;
    case 'frame':
      next.equippedFrameId = item.id;
      break;
    case 'entry_effect':
      next.equippedEntryEffectId = item.id;
      break;
    case 'name_style':
      next.equippedNameStyleId = item.id;
      break;
    case 'profile_banner':
      next.equippedBannerId = item.id;
      break;
    case 'title':
      next.equippedTitleId = item.id;
      break;
    case 'chat_bubble':
      next.equippedChatBubbleId = item.id;
      break;
    case 'emoji_pack':
      break;
    case 'footstep_trail':
      next.equippedTrailId = item.id;
      break;
  }
  return next;
}
