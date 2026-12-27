import { createGuessDrawingPlayer } from '@/domain/guessDrawing';
import { createHideAndSeekPlayer } from '@/domain/hideAndSeek';
import {
  buildPublicCosmeticsFromWallet,
  sanitizePublicCosmetics,
} from '@/domain/publicCosmetics';
import { FirebaseCoinEconomyService } from '@/services/firebase/FirebaseCoinEconomyService';
import { FirebaseGameRoomService } from '@/services/firebase/FirebaseGameRoomService';
import { FirebaseHangoutVoiceRoomService } from '@/services/firebase/FirebaseHangoutVoiceRoomService';
import type { FirestoreDriver } from '@/services/firebase/firebaseTypes';
import { MockGameRoomService } from '@/services/mock/MockGameRoomService';

function createMemoryFirestore() {
  const store = new Map<string, Record<string, unknown>>();
  const writes: Array<{ path: string; data: Record<string, unknown> }> = [];
  let failPathPrefix: string | null = null;

  const firestore: FirestoreDriver = {
    async getDoc<T>(path: string): Promise<T | null> {
      const hit = store.get(path);
      return hit ? (JSON.parse(JSON.stringify(hit)) as T) : null;
    },
    async setDoc(path: string, data: Record<string, unknown>, merge?: boolean): Promise<void> {
      if (failPathPrefix && path.startsWith(failPathPrefix)) {
        throw new Error(`Simulated failure writing ${path}`);
      }
      writes.push({ path, data: JSON.parse(JSON.stringify(data)) as Record<string, unknown> });
      if (merge && store.has(path)) {
        store.set(path, {
          ...store.get(path)!,
          ...(JSON.parse(JSON.stringify(data)) as Record<string, unknown>),
        });
      } else {
        store.set(path, JSON.parse(JSON.stringify(data)) as Record<string, unknown>);
      }
    },
    async deleteDoc(path: string): Promise<void> {
      store.delete(path);
    },
    async queryCollection<T>(collectionPath: string) {
      const prefix = `${collectionPath}/`;
      const out: Array<{ id: string; data: T }> = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
          out.push({
            id: k.slice(prefix.length),
            data: JSON.parse(JSON.stringify(v)) as T,
          });
        }
      }
      return out;
    },
    onDocSnapshot() {
      return () => undefined;
    },
  };

  return {
    store,
    writes,
    firestore,
    setFailPathPrefix: (prefix: string | null) => {
      failPathPrefix = prefix;
    },
  };
}

describe('Cross-Player Public Cosmetic Mirroring & Safety', () => {
  it('extracts strictly safe equipped IDs and rejects forged/wrong-kind values', () => {
    const safe = buildPublicCosmeticsFromWallet({
      equippedAvatarId: 'av-loop-prism',
      equippedFrameId: 'fr-royal',
      equippedNameStyleId: 'ns-cyan',
      equippedBannerId: 'bn-sunset',
      equippedTitleId: 'tt-mvp',
      equippedChatBubbleId: 'cb-gold',
      equippedEntryEffectId: 'fx-royal',
      equippedTrailId: 'tr-flame',
    });

    expect(safe).toEqual({
      equippedAvatarStyleId: 'av-loop-prism',
      equippedFrameId: 'fr-royal',
      equippedNameStyleId: 'ns-cyan',
      equippedBannerId: 'bn-sunset',
      equippedTitleId: 'tt-mvp',
      equippedChatBubbleId: 'cb-gold',
      equippedEntryEffectId: 'fx-royal',
      equippedTrailId: 'tr-flame',
    });

    const sanitized = sanitizePublicCosmetics({
      equippedFrameId: 'tt-mvp', // wrong kind!
      equippedTitleId: '<script>alert(1)</script>',
      equippedNameStyleId: 'ns-gold',
      balance: 999999,
      doubleXpMatchesLeft: 99,
    });
    expect(sanitized).toEqual({ equippedNameStyleId: 'ns-gold' });
    expect((sanitized as Record<string, unknown>).balance).toBeUndefined();
    expect((sanitized as Record<string, unknown>).doubleXpMatchesLeft).toBeUndefined();
  });

  it('mirrors equipped cosmetics to public_profiles without leaking private wallet data and survives mirror failures', async () => {
    const mem = createMemoryFirestore();
    mem.store.set('public_profiles/u1', {
      displayName: 'Asha',
      avatarId: 'av-sky',
      rank: 'Gold',
      rankPoints: 1200,
      wins: 10,
    });
    mem.store.set('public_profiles/u2', {
      displayName: 'Ravi',
      avatarId: 'av-mint',
      rank: 'Diamond',
      rankPoints: 2400,
      wins: 25,
      publicCosmetics: {
        equippedFrameId: 'fr-royal',
        equippedNameStyleId: 'ns-emerald',
        equippedTitleId: 'tt-king',
        equippedBannerId: 'injected-garbage',
      },
    });
    mem.store.set('users_private/u1', {
      wallet: {
        balance: 1000,
        dailyCheckInClaimedDate: null,
        dailyStreak: 0,
        ownedAvatarIds: ['av-sky'],
        ownedBadgeIds: ['bd-mic'],
        equippedAvatarId: 'av-sky',
        equippedBadgeId: 'bd-mic',
        doubleXpMatchesLeft: 2,
        transactions: [],
      },
      processedEconomyKeys: ['seed-key'],
    });

    const econ = new FirebaseCoinEconomyService(mem.firestore);
    await econ.hydrateForUser('u1');

    // Other players' sanitized cosmetics appear on the real leaderboard
    const board = econ.getLeaderboard({
      id: 'u1',
      displayName: 'Asha',
      avatarId: 'av-sky',
      rank: 'Gold',
      rankPoints: 1200,
    });
    const ravi = board.find((e) => e.playerId === 'u2');
    expect(ravi?.equippedCosmetics).toEqual({
      equippedFrameId: 'fr-royal',
      equippedNameStyleId: 'ns-emerald',
      equippedTitleId: 'tt-king',
    });

    // Purchase cosmetic mirrors ONLY publicCosmetics onto public_profiles/u1
    mem.writes.length = 0;
    const buy = await econ.purchaseCosmetic('fr-sparkle');
    expect(buy.ok).toBe(true);
    const pubWrite = mem.writes.find((w) => w.path === 'public_profiles/u1');
    expect(pubWrite).toBeDefined();
    expect((pubWrite!.data.publicCosmetics as Record<string, unknown>).equippedFrameId).toBe(
      'fr-sparkle',
    );
    expect(pubWrite!.data.wallet).toBeUndefined();
    expect(pubWrite!.data.balance).toBeUndefined();
    expect(pubWrite!.data.processedEconomyKeys).toBeUndefined();
    expect(pubWrite!.data.doubleXpMatchesLeft).toBeUndefined();

    // Even if public mirror fails, private wallet purchase stays committed!
    mem.setFailPathPrefix('public_profiles/');
    const buy2 = await econ.purchaseCosmetic('tt-mvp');
    expect(buy2.ok).toBe(true);
    expect(econ.getWallet().equippedTitleId).toBe('tt-mvp');
    mem.setFailPathPrefix(null);
  });

  it('preserves equippedCosmetics across Who\'s The Spy, Hangout, Hide & Seek, and Guess My Drawing projections', async () => {
    const showcase = {
      equippedFrameId: 'fr-royal',
      equippedNameStyleId: 'ns-cyan',
      equippedTitleId: 'tt-trickster',
      equippedChatBubbleId: 'cb-gold',
      equippedTrailId: 'tr-frost',
    };

    // Hide & Seek & Guess My Drawing builders
    const hsPlayer = createHideAndSeekPlayer(
      { id: 'u1', displayName: 'Asha', avatarId: 'av-sky', rank: 'Gold', level: 4, equippedCosmetics: showcase },
      0,
      true,
    );
    expect(hsPlayer.equippedCosmetics).toEqual(showcase);

    const gdPlayer = createGuessDrawingPlayer(
      { id: 'u1', displayName: 'Asha', avatarId: 'av-sky', rank: 'Gold', level: 4, equippedCosmetics: showcase },
      1,
      true,
    );
    expect(gdPlayer.equippedCosmetics).toEqual(showcase);

    // Hangout Voice Room create + join
    const mem = createMemoryFirestore();
    const hangout = new FirebaseHangoutVoiceRoomService(mem.firestore);
    const created = await hangout.createRoom({
      title: 'Late Chill',
      topic: 'chill',
      host: {
        id: 'u1',
        displayName: 'Asha',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 4,
        equippedCosmetics: showcase,
      },
    });
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.room.participants[0].equippedCosmetics).toEqual(showcase);
    }

    // Who's The Spy create + joinByCode
    const spyDelegate = new MockGameRoomService(false, false);
    const spy = new FirebaseGameRoomService(mem.firestore, spyDelegate);
    const spyRoom = await spy.createRoom({
      mode: 'quick',
      isPrivate: false,
      entryFee: 5,
      host: {
        id: 'u1',
        displayName: 'Asha',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 4,
        equippedCosmetics: showcase,
      },
    });
    expect(spyRoom.players[0].equippedCosmetics).toEqual(showcase);

    const joined = await spy.joinRoomByCode(spyRoom.roomCode, {
      id: 'u2',
      displayName: 'Ravi',
      avatarId: 'av-mint',
      badgeId: 'bd-mic',
      rank: 'Silver',
      level: 2,
      equippedCosmetics: { equippedFrameId: 'fr-neon', equippedTitleId: 'tt-mvp' },
    });
    expect(joined.ok).toBe(true);
    if (joined.ok) {
      expect(joined.state.players.find((p) => p.id === 'u2')?.equippedCosmetics).toEqual({
        equippedFrameId: 'fr-neon',
        equippedTitleId: 'tt-mvp',
      });
    }
  });
});
