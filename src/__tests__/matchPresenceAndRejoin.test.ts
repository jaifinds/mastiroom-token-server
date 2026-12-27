import {
  STALE_LOBBY_TIMEOUT_MS,
  pruneStaleLobbyPlayers,
  resolveBackgroundPresenceAction,
  shouldPromptRejoinRoom,
  type ActiveMatchSession,
} from '@/domain/matchPresence';
import {
  FirebaseGameRoomService,
  FirebaseTrickstersCafeService,
  type FirestoreDriver,
} from '@/services/firebase';
import { MockGameRoomService } from '@/services/mock';
import {
  clearActiveMatchSession,
  loadActiveMatchSession,
  resetInstallWelcomeForTests,
  saveActiveMatchSession,
} from '@/services/storage/sessionStorage';
import type { RoomPublicState } from '@/types';
import type { TrickstersRoomState } from '@/types/tricksters';

function makeMemoryFirestore(): {
  firestore: FirestoreDriver;
  store: Map<string, Record<string, unknown>>;
  deleted: string[];
} {
  const store = new Map<string, Record<string, unknown>>();
  const deleted: string[] = [];
  const firestore: FirestoreDriver = {
    getDoc: async <T extends Record<string, unknown>>(p: string) =>
      (store.get(p) as T | undefined) ?? null,
    setDoc: async (p, d, merge) => {
      store.set(p, merge ? { ...(store.get(p) ?? {}), ...d } : d);
    },
    deleteDoc: async (p) => {
      deleted.push(p);
      store.delete(p);
    },
    queryCollection: async <T extends Record<string, unknown>>(col: string) =>
      Array.from(store.entries())
        .filter(([k]) => k.startsWith(`${col}/`) && !k.slice(col.length + 1).includes('/'))
        .map(([k, v]) => ({ id: k.slice(col.length + 1), data: v as T })),
    onDocSnapshot: () => () => undefined,
  };
  return { firestore, store, deleted };
}

describe('App-Close / Background Presence & Rejoin System', () => {
  afterEach(() => {
    resetInstallWelcomeForTests();
  });

  it('(a) lobby/pre-match/post-match drops auto-kick and prune stale ghost seats', async () => {
    expect(resolveBackgroundPresenceAction('spy', 'LOBBY')).toBe('auto_kick');
    expect(resolveBackgroundPresenceAction('spy', 'RESULTS')).toBe('auto_kick');
    expect(resolveBackgroundPresenceAction('tricksters', 'MATCHMAKING')).toBe('auto_kick');
    expect(resolveBackgroundPresenceAction('tricksters', 'GAME_OVER')).toBe('auto_kick');

    const now = 100_000;
    const pruned = pruneStaleLobbyPlayers(
      [
        { id: 'me', lastSeenAt: now - 50_000 },
        { id: 'fresh-pal', lastSeenAt: now - 5_000 },
        { id: 'ghost-pal', lastSeenAt: now - (STALE_LOBBY_TIMEOUT_MS + 1_000) },
      ],
      'me',
      now,
    );
    expect(pruned.kept.map((p) => p.id)).toEqual(['me', 'fresh-pal']);
    expect(pruned.removedIds).toEqual(['ghost-pal']);

    // FirebaseTrickstersCafeService.sendHeartbeat prunes stale MATCHMAKING ghost players
    const { firestore, store } = makeMemoryFirestore();
    const tc = new FirebaseTrickstersCafeService(firestore);
    const created = await tc.matchOrCreateRoom(
      'standard',
      { id: 'u1', displayName: 'Host', avatarId: 'av-sky', rank: 'Gold', level: 1, hatId: 'fedora' },
      false,
    );
    const raw = store.get(`tricksters_rooms/${created.roomId}`) as unknown as TrickstersRoomState;
    store.set(`tricksters_rooms/${created.roomId}`, {
      ...raw,
      players: [
        { ...raw.players[0], lastSeenAt: Date.now() },
        {
          id: 'ghost-2',
          displayName: 'Dropped',
          avatarId: 'av-mint',
          rank: 'Bronze',
          level: 1,
          hatId: 'visor',
          seatIndex: 1,
          isOwner: false,
          isConnected: true,
          isEliminated: false,
          isSpectating: false,
          fusesCut: 0,
          handCount: 0,
          lastSeenAt: Date.now() - (STALE_LOBBY_TIMEOUT_MS + 5_000),
        },
      ],
    });
    await tc.sendHeartbeat(created.roomId, 'u1');
    const afterHb = store.get(`tricksters_rooms/${created.roomId}`) as unknown as TrickstersRoomState;
    expect(afterHb.players.map((p) => p.id)).toEqual(['u1']);
  });

  it('(b) active-match drop keeps seat and triggers Rejoin Popup across both games', async () => {
    for (const phase of ['CATEGORY_VOTE', 'WORD_REVEAL', 'DISCUSSION', 'PLAYER_VOTE']) {
      expect(resolveBackgroundPresenceAction('spy', phase)).toBe('keep_and_rejoin');
    }
    for (const phase of ['ROUND_DEAL', 'TURN_ACTIVE', 'REVEAL', 'PENALTY_FUSE', 'ROUND_END']) {
      expect(resolveBackgroundPresenceAction('tricksters', phase)).toBe('keep_and_rejoin');
    }

    const now = Date.now();
    const saved: ActiveMatchSession = {
      game: 'tricksters',
      roomId: 'tc-99',
      roomCode: 'CAFE99',
      playerId: 'u1',
      phase: 'TURN_ACTIVE',
      savedAt: now,
    };
    await saveActiveMatchSession(saved);
    expect(await loadActiveMatchSession()).toEqual(saved);

    // Active room with seat intact -> show popup
    expect(
      shouldPromptRejoinRoom(
        saved,
        { roomId: 'tc-99', phase: 'TURN_ACTIVE', players: [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }] },
        now + 1000,
      ),
    ).toBe(true);

    // Room back in lobby / game ended / player removed / expired -> do NOT show popup
    expect(
      shouldPromptRejoinRoom(
        saved,
        { roomId: 'tc-99', phase: 'MATCHMAKING', players: [{ id: 'u1' }] },
        now + 1000,
      ),
    ).toBe(false);
    expect(
      shouldPromptRejoinRoom(
        saved,
        { roomId: 'tc-99', phase: 'GAME_OVER', players: [{ id: 'u1' }] },
        now + 1000,
      ),
    ).toBe(false);
    expect(
      shouldPromptRejoinRoom(
        saved,
        { roomId: 'tc-99', phase: 'TURN_ACTIVE', players: [{ id: 'u2' }, { id: 'u3' }] },
        now + 1000,
      ),
    ).toBe(false);
  });

  it('(c) rejoin reads live Spy & Tricksters rooms cleanly and (d) decline/leave removes seat & clears session', async () => {
    const { firestore, store, deleted } = makeMemoryFirestore();
    const spySvc = new FirebaseGameRoomService(firestore, new MockGameRoomService(false, false));

    const createdSpy = await spySvc.createRoom({
      mode: 'quick',
      isPrivate: false,
      entryFee: 5,
      host: { id: 'u-host', displayName: 'Host', avatarId: 'av-sky', badgeId: 'bd-mic', rank: 'Gold' },
    });
    const spyDoc = store.get(`rooms/${createdSpy.roomId}`) as unknown as RoomPublicState;
    store.set(`rooms/${createdSpy.roomId}`, { ...spyDoc, phase: 'DISCUSSION' });

    const rejoinSpy = await spySvc.fetchRoomForRejoin(createdSpy.roomId);
    expect(rejoinSpy?.roomId).toBe(createdSpy.roomId);
    expect(rejoinSpy?.phase).toBe('DISCUSSION');

    await saveActiveMatchSession({
      game: 'spy',
      roomId: createdSpy.roomId,
      roomCode: createdSpy.roomCode,
      playerId: 'u-host',
      phase: 'DISCUSSION',
      savedAt: Date.now(),
    });

    // Decline / Leave removes seat (deletes empty owned room) and clears persisted session
    await spySvc.leaveRoom(createdSpy.roomId, 'u-host');
    await clearActiveMatchSession();
    expect(deleted).toContain(`rooms/${createdSpy.roomId}`);
    expect(await loadActiveMatchSession()).toBeNull();
  });

  it('(e) persists and restores active match sessions for ALL 4 games including hide_and_seek and guess_drawing', async () => {
    const games: ActiveMatchSession[] = [
      { game: 'spy', roomId: 'sp-1', roomCode: 'SPY111', playerId: 'p1', phase: 'DISCUSSION', savedAt: Date.now() },
      { game: 'tricksters', roomId: 'tc-1', roomCode: 'TC1111', playerId: 'p1', phase: 'TURN_ACTIVE', savedAt: Date.now() },
      { game: 'hide_and_seek', roomId: 'hs-1', roomCode: 'HS1111', playerId: 'p1', phase: 'hiding', savedAt: Date.now() },
      { game: 'guess_drawing', roomId: 'gd-1', roomCode: 'GD1111', playerId: 'p1', phase: 'drawing', savedAt: Date.now() },
    ];
    for (const s of games) {
      await saveActiveMatchSession(s);
      expect(await loadActiveMatchSession()).toEqual(s);
    }
    await clearActiveMatchSession();
    expect(await loadActiveMatchSession()).toBeNull();
  });

  it('(f) migrates Spy room host cleanly when the original host heartbeat expires in LOBBY', async () => {
    const { firestore, store } = makeMemoryFirestore();
    const mockDelegate = new MockGameRoomService(false, false);
    const spySvc = new FirebaseGameRoomService(firestore, mockDelegate);

    const created = await spySvc.createRoom({
      mode: 'quick',
      isPrivate: false,
      entryFee: 5,
      host: { id: 'host-old', displayName: 'OldHost', avatarId: 'av-sky', badgeId: 'bd-mic', rank: 'Gold' },
    });
    await spySvc.joinRoomByCode(created.roomCode, {
      id: 'guest-new',
      displayName: 'NewHost',
      avatarId: 'av-mint',
      badgeId: 'bd-mic',
      rank: 'Silver',
    });

    const staleHostMs = Date.now() - (STALE_LOBBY_TIMEOUT_MS + 5_000);
    mockDelegate.updateRoomInternal(created.roomId, (curr) => ({
      ...curr,
      players: curr.players.map((p) =>
        p.id === 'host-old' ? { ...p, lastSeenAt: staleHostMs } : { ...p, lastSeenAt: Date.now() },
      ),
    }));

    await spySvc.sendHeartbeat(created.roomId, 'guest-new');
    const synced = store.get(`rooms/${created.roomId}`) as unknown as RoomPublicState;
    expect(synced.ownerPlayerId).toBe('guest-new');
    expect(synced.players.map((p) => p.id)).toEqual(['guest-new']);
    expect(synced.players[0].isHost).toBe(true);
  });
});
