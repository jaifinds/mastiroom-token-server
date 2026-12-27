import {
  COSMETIC_CATALOG,
  DEFAULT_BANNER_ID,
  DEFAULT_CHAT_BUBBLE_ID,
  DEFAULT_EMOJI_PACK_ID,
  DEFAULT_ENTRY_EFFECT_ID,
  DEFAULT_FRAME_ID,
  DEFAULT_NAME_STYLE_ID,
  DEFAULT_TITLE_ID,
  DEFAULT_TRAIL_ID,
  ECONOMY_CONFIG,
} from '@/constants/economy';
import { ALL_HUB_GAMES, HOME_MAIN_GAMES } from '@/constants/gameHub';
import {
  resolveChatBubbleStyle,
  resolveNameStyleColor,
  resolveProfileBannerGradient,
  resolveTitleTag,
  resolveTrailColorHex,
  resolveUnlockedEmojis,
} from '@/domain/cosmeticStyles';
import { MILESTONE_CHESTS, TASK_DEFINITIONS } from '@/domain/tasks';
import { TRICKSTERS_GIFTS } from '@/domain/trickstersCafe';
import {
  TURN_REACTION_COSTS,
  TURN_REACTION_TTL_MS,
  createTurnReactionEvent,
  formatTurnReactionNotice,
  pruneExpiredReactions,
} from '@/domain/turnReactions';
import { createServiceContainer } from '@/services/ServiceContainer';
import { FirebaseCoinEconomyService } from '@/services/firebase/FirebaseCoinEconomyService';
import { FirebaseGuessDrawingService } from '@/services/firebase/FirebaseGuessDrawingService';
import type { FirestoreDriver } from '@/services/firebase/firebaseTypes';
import { MockCoinEconomyService } from '@/services/mock/MockCoinEconomyService';
import { pickCustomGalleryAvatar } from '@/services/storage/galleryPicker';

describe('Overhaul — Rebalanced Gold Tasks, Sinks, Reactions & Multi-Game Hub', () => {
  it('reduces daily/growth task and milestone Gold rewards to prevent inflation', () => {
    const dailyCoinsTotal = TASK_DEFINITIONS.filter((t) => t.tab === 'daily').reduce(
      (sum, t) => sum + t.rewardCoins,
      0,
    );
    const milestoneCoinsTotal = MILESTONE_CHESTS.reduce((sum, m) => sum + m.rewardCoins, 0);
    expect(dailyCoinsTotal).toBeLessThanOrEqual(12);
    expect(milestoneCoinsTotal).toBeLessThanOrEqual(30);
    expect(TASK_DEFINITIONS.find((t) => t.id === 'daily-play-1')?.rewardCoins).toBe(2);
    expect(TASK_DEFINITIONS.find((t) => t.id === 'daily-win-1')?.rewardCoins).toBe(4);
  });

  it('prices Egg and Rose at strictly 1x Gold with auto-expiring chat notices', async () => {
    expect(ECONOMY_CONFIG.eggActionCost).toBe(1);
    expect(ECONOMY_CONFIG.roseActionCost).toBe(1);
    expect(TURN_REACTION_COSTS.egg).toBe(1);
    expect(TURN_REACTION_COSTS.rose).toBe(1);
    expect(TRICKSTERS_GIFTS.find((g) => g.id === 'egg')?.costCoins).toBe(1);
    expect(TRICKSTERS_GIFTS.find((g) => g.id === 'flower')?.costCoins).toBe(1);

    expect(formatTurnReactionNotice('egg', 'Asha', 'Ravi')).toBe('Asha threw an egg on Ravi');
    expect(formatTurnReactionNotice('rose', 'Ravi', 'Asha')).toBe('Ravi sent a rose to Asha');

    const ev = createTurnReactionEvent(
      'egg',
      { id: 'u1', displayName: 'Asha' },
      { id: 'u2', displayName: 'Ravi' },
      10_000,
    );
    expect(ev.expiresAtMs).toBe(10_000 + TURN_REACTION_TTL_MS);
    expect(pruneExpiredReactions([ev], 10_500)).toHaveLength(1);
    expect(pruneExpiredReactions([ev], ev.expiresAtMs + 1)).toHaveLength(0);

    const econ = new MockCoinEconomyService(2);
    const eggDebit = await econ.spendGoldAction('egg:1', 1, 'social_gift', 'Egg');
    const roseDebit = await econ.spendGoldAction('rose:1', 1, 'social_gift', 'Rose');
    const overDebit = await econ.spendGoldAction('egg:2', 1, 'social_gift', 'Egg');
    expect(eggDebit.ok).toBe(true);
    expect(roseDebit.ok).toBe(true);
    expect(overDebit.ok).toBe(false);
    expect(overDebit.errorCode).toBe('INSUFFICIENT_FUNDS');
    expect(econ.getWallet().balance).toBe(0);
  });

  it('unlocks and equips animated avatars, frames, entry FX, and custom gallery DP fee', async () => {
    expect(COSMETIC_CATALOG.some((c) => c.kind === 'frame' && Boolean(c.animatedStyle))).toBe(true);
    expect(
      COSMETIC_CATALOG.some((c) => c.kind === 'animated_avatar' && Boolean(c.animatedStyle)),
    ).toBe(true);
    expect(COSMETIC_CATALOG.some((c) => c.kind === 'entry_effect')).toBe(true);

    const econ = new MockCoinEconomyService(1200);
    expect(econ.getWallet().equippedFrameId).toBe(DEFAULT_FRAME_ID);
    expect(econ.getWallet().equippedEntryEffectId).toBe(DEFAULT_ENTRY_EFFECT_ID);

    expect((await econ.equipCosmetic('fr-royal')).ok).toBe(false);
    expect((await econ.purchaseCosmetic('fr-royal')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('av-loop-prism')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('fx-electric')).ok).toBe(true);

    const w = econ.getWallet();
    expect(w.equippedFrameId).toBe('fr-royal');
    expect(w.equippedAvatarId).toBe('av-loop-prism');
    expect(w.equippedEntryEffectId).toBe('fx-electric');

    const dpFee = await econ.spendGoldAction(
      'dp:u1:1',
      ECONOMY_CONFIG.customGalleryDpFee,
      'gallery_dp_fee',
      'Custom Gallery DP',
    );
    expect(dpFee.ok).toBe(true);
    expect(econ.getWallet().customDpUnlocked).toBe(true);

    // Safe non-crash fallback in Jest environment (zero fake photo URIs)
    const pickRes = await pickCustomGalleryAvatar();
    expect(pickRes.ok).toBe(false);
    expect(pickRes.uri).toBeUndefined();
  });

  it('exposes all 4 real games on ALL_HUB_GAMES while preserving HOME_MAIN_GAMES length 2', () => {
    expect(HOME_MAIN_GAMES).toHaveLength(2);
    expect(ALL_HUB_GAMES.map((g) => g.id)).toEqual([
      'tricksters_cafe',
      'hide_and_seek',
      'guess_drawing',
      'whos_the_spy',
    ]);
  });

  it('unlocks and equips name styles, banners, titles, chat bubbles, emoji packs, and 3D footstep trails', async () => {
    const econ = new MockCoinEconomyService(2000);
    const initial = econ.getWallet();
    expect(initial.equippedNameStyleId).toBe(DEFAULT_NAME_STYLE_ID);
    expect(initial.equippedBannerId).toBe(DEFAULT_BANNER_ID);
    expect(initial.equippedTitleId).toBe(DEFAULT_TITLE_ID);
    expect(initial.equippedChatBubbleId).toBe(DEFAULT_CHAT_BUBBLE_ID);
    expect(initial.ownedEmojiPackIds).toContain(DEFAULT_EMOJI_PACK_ID);
    expect(initial.equippedTrailId).toBe(DEFAULT_TRAIL_ID);

    expect((await econ.equipCosmetic('ns-cyan')).ok).toBe(false);
    expect((await econ.purchaseCosmetic('ns-cyan')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('bn-sunset')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('tt-mvp')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('cb-gold')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('ep-hype')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('ep-royal')).ok).toBe(true);
    expect((await econ.purchaseCosmetic('tr-flame')).ok).toBe(true);

    const w = econ.getWallet();
    expect(w.equippedNameStyleId).toBe('ns-cyan');
    expect(w.equippedBannerId).toBe('bn-sunset');
    expect(w.equippedTitleId).toBe('tt-mvp');
    expect(w.equippedChatBubbleId).toBe('cb-gold');
    expect(w.ownedEmojiPackIds).toEqual(expect.arrayContaining(['ep-starter', 'ep-hype', 'ep-royal']));
    expect(w.equippedTrailId).toBe('tr-flame');

    expect(resolveNameStyleColor(w.equippedNameStyleId)).toBe('#38BDF8');
    expect(resolveNameStyleColor('missing')).toBe('#FFFFFF');
    expect(resolveProfileBannerGradient(w.equippedBannerId)).toEqual(['#F97316', '#DB2777']);
    expect(resolveTitleTag(w.equippedTitleId)?.text).toBe('MVP');
    expect(resolveTitleTag('tt-none')).toBeNull();
    expect(resolveChatBubbleStyle(w.equippedChatBubbleId)?.border).toBe('#FDE047');
    expect(resolveChatBubbleStyle('cb-default')).toBeNull();
    const emojis = resolveUnlockedEmojis(w.ownedEmojiPackIds);
    expect(emojis).toEqual(expect.arrayContaining(['😂', '🚀', '👑']));
    expect(resolveTrailColorHex(w.equippedTrailId)).toBe(0xf97316);
    expect(resolveTrailColorHex('unknown')).toBe(0xffffff);
  });

  it('handles 2x XP booster purchase, idempotency, insufficient funds, and match consumption', async () => {
    expect(ECONOMY_CONFIG.doubleXpBoosterCost).toBe(80);
    expect(ECONOMY_CONFIG.doubleXpBoosterMatches).toBe(3);

    const broke = new MockCoinEconomyService(79);
    const failRes = await broke.purchaseDoubleXpBooster('xp:low');
    expect(failRes.ok).toBe(false);
    expect(failRes.errorCode).toBe('INSUFFICIENT_FUNDS');
    expect(broke.getWallet().doubleXpMatchesLeft).toBe(0);

    const econ = new MockCoinEconomyService(160);
    const buy = await econ.purchaseDoubleXpBooster('xp:1');
    expect(buy.ok).toBe(true);
    expect(econ.getWallet().balance).toBe(80);
    expect(econ.getWallet().doubleXpMatchesLeft).toBe(3);

    const dup = await econ.purchaseDoubleXpBooster('xp:1');
    expect(dup.ok).toBe(false);
    expect(dup.errorCode).toBe('DUPLICATE_REQUEST');
    expect(econ.getWallet().doubleXpMatchesLeft).toBe(3);

    expect(await econ.consumeDoubleXpBooster()).toBe(true);
    expect(econ.getWallet().doubleXpMatchesLeft).toBe(2);
    expect(await econ.consumeDoubleXpBooster()).toBe(true);
    expect(await econ.consumeDoubleXpBooster()).toBe(true);
    expect(econ.getWallet().doubleXpMatchesLeft).toBe(0);
    expect(await econ.consumeDoubleXpBooster()).toBe(false);
  });

  it('charges Rename Card fee strictly when affordable and enforces idempotency', async () => {
    expect(ECONOMY_CONFIG.renameCardFee).toBe(100);

    const low = new MockCoinEconomyService(50);
    const denied = await low.spendGoldAction(
      'rename:u1:1',
      ECONOMY_CONFIG.renameCardFee,
      'rename_card',
      'Rename Card',
    );
    expect(denied.ok).toBe(false);
    expect(denied.errorCode).toBe('INSUFFICIENT_FUNDS');
    expect(low.getWallet().balance).toBe(50);

    const okEcon = new MockCoinEconomyService(150);
    const charged = await okEcon.spendGoldAction(
      'rename:u1:1',
      ECONOMY_CONFIG.renameCardFee,
      'rename_card',
      'Rename Card',
    );
    expect(charged.ok).toBe(true);
    expect(okEcon.getWallet().balance).toBe(50);

    const dup = await okEcon.spendGoldAction(
      'rename:u1:1',
      ECONOMY_CONFIG.renameCardFee,
      'rename_card',
      'Rename Card',
    );
    expect(dup.ok).toBe(false);
    expect(dup.errorCode).toBe('DUPLICATE_REQUEST');
  });

  it('never fabricates real-only multiplayer services or fake gallery URIs', async () => {
    const mockContainer = createServiceContainer({}, true);
    expect(mockContainer.tricksters).toBeNull();
    expect(mockContainer.hideAndSeek).toBeNull();
    expect(mockContainer.guessDrawing).toBeNull();

    const prodNoFirebase = createServiceContainer({}, false);
    expect(prodNoFirebase.tricksters).toBeNull();
    expect(prodNoFirebase.hideAndSeek).toBeNull();
    expect(prodNoFirebase.guessDrawing).toBeNull();

    const pickRes = await pickCustomGalleryAvatar();
    expect(pickRes.ok).toBe(false);
    expect(pickRes.uri).toBeUndefined();
  });

  it('commits Firebase economy mutations in a single atomic persist() with full rollback on error', async () => {
    const store = new Map<string, Record<string, unknown>>();
    let setDocCalls = 0;
    let shouldFail = false;

    const fakeFirestore: FirestoreDriver = {
      async getDoc<T>(path: string): Promise<T | null> {
        return (store.get(path) as T | undefined) ?? null;
      },
      async setDoc(path: string, data: Record<string, unknown>): Promise<void> {
        setDocCalls += 1;
        if (shouldFail) throw new Error('Simulated offline write failure');
        store.set(path, JSON.parse(JSON.stringify(data)) as Record<string, unknown>);
      },
      async deleteDoc(path: string): Promise<void> {
        store.delete(path);
      },
      async queryCollection() {
        return [];
      },
      onDocSnapshot() {
        return () => undefined;
      },
    };

    store.set('users_private/u-atomic', {
      wallet: {
        balance: 500,
        dailyCheckInClaimedDate: null,
        dailyStreak: 0,
        ownedAvatarIds: ['av-sky', 'av-mint'],
        ownedBadgeIds: ['bd-mic'],
        equippedAvatarId: 'av-sky',
        equippedBadgeId: 'bd-mic',
        transactions: [],
      },
      processedEconomyKeys: [],
    });

    const econ = new FirebaseCoinEconomyService(fakeFirestore);
    await econ.hydrateForUser('u-atomic');

    // 1. Failed daily check-in rolls back balance, date, streak, and idempotency key
    setDocCalls = 0;
    shouldFail = true;
    const failedDaily = await econ.claimDailyCheckIn('2026-12-27');
    expect(failedDaily.ok).toBe(false);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().balance).toBe(500);
    expect(econ.getWallet().dailyCheckInClaimedDate).toBeNull();
    expect(econ.getWallet().dailyStreak).toBe(0);

    // Retry succeeds in a single write
    setDocCalls = 0;
    shouldFail = false;
    const okDaily = await econ.claimDailyCheckIn('2026-12-27');
    expect(okDaily.ok).toBe(true);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().dailyCheckInClaimedDate).toBe('2026-12-27');
    expect(econ.getWallet().dailyStreak).toBe(1);
    const balAfterDaily = econ.getWallet().balance;

    // 2. Failed purchaseCosmetic rolls back balance & ownership atomically
    setDocCalls = 0;
    shouldFail = true;
    const failedCosmetic = await econ.purchaseCosmetic('ns-cyan');
    expect(failedCosmetic.ok).toBe(false);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().balance).toBe(balAfterDaily);
    expect(econ.getWallet().ownedNameStyleIds).not.toContain('ns-cyan');

    setDocCalls = 0;
    shouldFail = false;
    const okCosmetic = await econ.purchaseCosmetic('ns-cyan');
    expect(okCosmetic.ok).toBe(true);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().equippedNameStyleId).toBe('ns-cyan');
    const balAfterCosmetic = econ.getWallet().balance;

    // 3. Failed purchaseDoubleXpBooster rolls back balance & booster count atomically
    setDocCalls = 0;
    shouldFail = true;
    const failedBoost = await econ.purchaseDoubleXpBooster('xp:atomic:1');
    expect(failedBoost.ok).toBe(false);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().balance).toBe(balAfterCosmetic);
    expect(econ.getWallet().doubleXpMatchesLeft).toBe(0);

    setDocCalls = 0;
    shouldFail = false;
    const okBoost = await econ.purchaseDoubleXpBooster('xp:atomic:1');
    expect(okBoost.ok).toBe(true);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().doubleXpMatchesLeft).toBe(3);
    const balAfterBoost = econ.getWallet().balance;

    // 4. gallery_dp_fee writes unlock + dpUri atomically & rejects unsafe URIs
    setDocCalls = 0;
    shouldFail = true;
    const failedDp = await econ.spendGoldAction(
      'dp:atomic:1',
      50,
      'gallery_dp_fee',
      'Custom Gallery DP',
      { dpUri: 'content://media/photo-1' },
    );
    expect(failedDp.ok).toBe(false);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().balance).toBe(balAfterBoost);
    expect(econ.getWallet().customDpUnlocked).toBe(false);
    expect(econ.getWallet().customDpUri).toBeNull();

    setDocCalls = 0;
    shouldFail = false;
    const okDp = await econ.spendGoldAction(
      'dp:atomic:1',
      50,
      'gallery_dp_fee',
      'Custom Gallery DP',
      { dpUri: 'content://media/photo-1' },
    );
    expect(okDp.ok).toBe(true);
    expect(setDocCalls).toBe(1);
    expect(econ.getWallet().customDpUnlocked).toBe(true);
    expect(econ.getWallet().customDpUri).toBe('content://media/photo-1');

    const badUriDp = await econ.spendGoldAction(
      'dp:atomic:2',
      50,
      'gallery_dp_fee',
      'Unsafe URI',
      { dpUri: 'javascript:alert(1)' },
    );
    expect(badUriDp.ok).toBe(true);
    expect(econ.getWallet().customDpUri).toBe('content://media/photo-1');
  });

  it('allows unlocked Gold emoji-pack reactions in Guess My Drawing while blocking arbitrary spam', async () => {
    const store = new Map<string, Record<string, unknown>>();
    const fakeFirestore: FirestoreDriver = {
      async getDoc<T>(path: string): Promise<T | null> {
        return (store.get(path) as T | undefined) ?? null;
      },
      async setDoc(path: string, data: Record<string, unknown>): Promise<void> {
        store.set(path, JSON.parse(JSON.stringify(data)) as Record<string, unknown>);
      },
      async deleteDoc(path: string): Promise<void> {
        store.delete(path);
      },
      async queryCollection() {
        return [];
      },
      onDocSnapshot() {
        return () => undefined;
      },
    };

    store.set('guess_drawing_rooms/gd-1', {
      roomId: 'gd-1',
      roomCode: 'ABCD',
      ownerPlayerId: 'u1',
      phase: 'drawing',
      players: [{ id: 'u1', displayName: 'Asha', avatarId: 'av-sky', score: 0, isReady: true, isSpectating: false, guessedCorrectly: false, roundPoints: 0 }],
      messages: [],
      strokes: [],
      wordChoices: [],
      maxPlayers: 6,
      roundNumber: 1,
      updatedAt: 1,
    });

    const svc = new FirebaseGuessDrawingService(fakeFirestore);
    await svc.sendReaction('gd-1', 'u1', '🚀');
    await svc.sendReaction('gd-1', 'u1', '👑');
    await svc.sendReaction('gd-1', 'u1', 'SPOILER_TEXT');
    const saved = store.get('guess_drawing_rooms/gd-1') as { messages: Array<{ text: string }> };
    expect(saved.messages.map((m) => m.text)).toEqual(['🚀', '👑']);
  });
});
