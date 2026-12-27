import fs from 'node:fs';
import path from 'node:path';
import {
  HOME_MAIN_GAMES,
  SPY_QUEUE_OPTIONS,
  SPY_VARIANT_OPTIONS,
} from '@/constants/gameHub';
import { trickstersAudio } from '@/services/tricksters/trickstersAudio';
import { triggerTrickstersHaptic } from '@/services/tricksters/trickstersHaptics';
import {
  lockTrickstersLandscape,
  restorePortraitOrientation,
} from '@/services/tricksters/trickstersOrientation';
import {
  TRICKSTERS_CONSTANTS,
  TRICKSTERS_GIFTS,
  TRICKSTERS_RULES_SLIDES,
  advanceToFusePenalty,
  assignRealFuses,
  buildTrickstersDeck,
  cutTrickstersFuse,
  dealTrickstersRound,
  getTrickstersSfxCue,
  isCardMatchingTheme,
  playTrickstersCards,
  resetTrickstersMatch,
  resolveTrickstersQuestion,
} from '@/domain/trickstersCafe';
import {
  LOOK_LIMITS,
  ZERO_LOOK_ANGLES,
  applyCameraDragDelta,
  clampCameraAngles,
  computeCameraPose,
  getRelativeSeatLayout,
} from '@/domain/trickstersCamera';
import { FirebaseTrickstersCafeService } from '@/services/firebase/FirebaseTrickstersCafeService';
import { createServiceContainer } from '@/services/ServiceContainer';
import type { TrickstersEngineSnapshot, TrickstersPlayerSeat } from '@/types/tricksters';

function makeSeats(count = 4): TrickstersPlayerSeat[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    displayName: `Player ${idx + 1}`,
    avatarId: 'av-sky',
    rank: 'Gold',
    level: 1,
    hatId: 'fedora',
    seatIndex: idx,
    isOwner: idx === 0,
    isConnected: true,
    isEliminated: false,
    isSpectating: false,
    fusesCut: 0,
    handCount: 0,
  }));
}

function makeSnapshot(seats = makeSeats(4)): TrickstersEngineSnapshot {
  return {
    room: {
      roomId: 'tc-room-1',
      roomCode: 'CAFE24',
      mode: 'standard',
      isPrivate: false,
      ownerPlayerId: seats[0].id,
      entryFee: 0,
      basePoints: 0,
      phase: 'MATCHMAKING',
      roundNumber: 0,
      themeCard: null,
      players: seats,
      maxPlayers: 4,
      activeTurnPlayerId: null,
      turnDeadlineMs: null,
      lastPlay: null,
      revealResult: null,
      fuseState: null,
      winnerPlayerId: null,
      bulletComments: [],
      updatedAt: 0,
    },
    handsByPlayerId: {},
    playedCardsById: {},
    realFuseByPlayerId: {},
  };
}

describe('Home Screen Game Hub & Who\'s The Spy Sub-Options', () => {
  it('shows strictly 2 main games on Home: Tricksters Cafe and Who\'s The Spy', () => {
    expect(HOME_MAIN_GAMES).toHaveLength(2);
    expect(HOME_MAIN_GAMES.map((g) => g.title)).toEqual([
      'Tricksters Cafe',
      "Who's The Spy",
    ]);
  });

  it('exposes Word/Wordless modes and Unranked/Ranked options inside Who\'s The Spy', () => {
    expect(SPY_VARIANT_OPTIONS.map((v) => v.id)).toEqual(['word', 'wordless']);
    expect(SPY_VARIANT_OPTIONS.map((v) => v.isWordlessSpy)).toEqual([false, true]);
    expect(SPY_QUEUE_OPTIONS.map((q) => q.label)).toEqual(['Unranked', 'Ranked']);
    expect(SPY_QUEUE_OPTIONS.map((q) => q.id)).toEqual(['classic', 'ranked']);
  });
});

describe('Tricksters Cafe Rules Engine (Up to Rules Slide 4 / 02:31)', () => {
  it('builds the exact 20-card deck (6 Sun, 6 Moon, 6 Star, 2 Magician) and 4 rules slides', () => {
    const deck = buildTrickstersDeck();
    expect(deck).toHaveLength(TRICKSTERS_CONSTANTS.totalDeckSize);
    expect(deck.filter((c) => c.kind === 'sun')).toHaveLength(6);
    expect(deck.filter((c) => c.kind === 'moon')).toHaveLength(6);
    expect(deck.filter((c) => c.kind === 'star')).toHaveLength(6);
    expect(deck.filter((c) => c.kind === 'magician')).toHaveLength(2);
    expect(TRICKSTERS_RULES_SLIDES).toHaveLength(4);
  });

  it('deals 5 cards to each of the 4 players and treats Magician as wild for any Theme', () => {
    const dealt = dealTrickstersRound(makeSnapshot(), () => 0.1, 1000);
    expect(dealt.room.phase).toBe('TURN_ACTIVE');
    expect(['sun', 'moon', 'star']).toContain(dealt.room.themeCard);

    let totalDealt = 0;
    for (const p of dealt.room.players) {
      expect(dealt.handsByPlayerId[p.id]).toHaveLength(5);
      expect(p.handCount).toBe(5);
      totalDealt += dealt.handsByPlayerId[p.id].length;
    }
    expect(totalDealt).toBe(20);

    expect(isCardMatchingTheme({ id: 'm1', kind: 'magician' }, 'sun')).toBe(true);
    expect(isCardMatchingTheme({ id: 'm1', kind: 'magician' }, 'moon')).toBe(true);
    expect(isCardMatchingTheme({ id: 'm1', kind: 'magician' }, 'star')).toBe(true);
    expect(isCardMatchingTheme({ id: 's1', kind: 'sun' }, 'moon')).toBe(false);
  });

  it('validates 1–3 card plays, resolves honest (green -> questioner penalized) and bluff (red -> previous penalized)', () => {
    const base = dealTrickstersRound(makeSnapshot(), () => 0.0, 1000);
    const controlled: TrickstersEngineSnapshot = {
      ...base,
      room: {
        ...base.room,
        themeCard: 'sun',
        activeTurnPlayerId: 'p-1',
      },
      handsByPlayerId: {
        'p-1': [
          { id: 'sun-1', kind: 'sun' },
          { id: 'mag-1', kind: 'magician' },
          { id: 'moon-1', kind: 'moon' },
          { id: 'sun-2', kind: 'sun' },
        ],
        'p-2': [
          { id: 'star-1', kind: 'star' },
          { id: 'sun-3', kind: 'sun' },
        ],
        'p-3': [{ id: 'moon-2', kind: 'moon' }],
        'p-4': [{ id: 'star-2', kind: 'star' }],
      },
    };

    // Reject 0 cards or 4 cards
    expect(() => playTrickstersCards(controlled, 'p-1', [])).toThrow(/1 and 3/);
    expect(() =>
      playTrickstersCards(controlled, 'p-1', ['sun-1', 'mag-1', 'moon-1', 'sun-2']),
    ).toThrow(/1 and 3/);

    // Honest play (Theme + Magician wild) -> Question fails -> questioner p-2 gets penalty
    const afterHonest = playTrickstersCards(controlled, 'p-1', ['sun-1', 'mag-1'], 2000);
    expect(afterHonest.room.activeTurnPlayerId).toBe('p-2');
    const honestReveal = resolveTrickstersQuestion(afterHonest, 'p-2', false, 3000);
    expect(honestReveal.room.revealResult?.questionSucceeded).toBe(false);
    expect(honestReveal.room.revealResult?.penalizedPlayerId).toBe('p-2');
    expect(honestReveal.room.revealResult?.revealedCards.every((c) => c.matchesTheme)).toBe(true);

    // Bluff play (includes Moon on Sun theme) -> Question succeeds -> p-1 gets penalty
    const afterBluff = playTrickstersCards(controlled, 'p-1', ['sun-1', 'moon-1'], 2000);
    const bluffReveal = resolveTrickstersQuestion(afterBluff, 'p-2', false, 3000);
    expect(bluffReveal.room.revealResult?.questionSucceeded).toBe(true);
    expect(bluffReveal.room.revealResult?.penalizedPlayerId).toBe('p-1');
    expect(bluffReveal.room.revealResult?.revealedCards.find((c) => c.id === 'moon-1')?.matchesTheme).toBe(false);
  });

  it('auto-questions when only 1 active player has cards left', () => {
    const base = dealTrickstersRound(makeSnapshot(makeSeats(2)), () => 0.0, 1000);
    const twoPlayer: TrickstersEngineSnapshot = {
      ...base,
      room: {
        ...base.room,
        themeCard: 'star',
        activeTurnPlayerId: 'p-1',
      },
      handsByPlayerId: {
        'p-1': [{ id: 'moon-1', kind: 'moon' }],
        'p-2': [{ id: 'star-1', kind: 'star' }],
      },
    };
    const after = playTrickstersCards(twoPlayer, 'p-1', ['moon-1'], 2000);
    expect(after.room.phase).toBe('REVEAL');
    expect(after.room.revealResult?.wasAutoQuestion).toBe(true);
    expect(after.room.revealResult?.penalizedPlayerId).toBe('p-1');
  });

  it('enforces the 3-fuse (3/3) penalty rule: safe cut reduces fuses, live cut eliminates and crowns winner', () => {
    const base = dealTrickstersRound(makeSnapshot(makeSeats(2)), () => 0.0, 1000);
    const readyForReveal: TrickstersEngineSnapshot = {
      ...base,
      room: {
        ...base.room,
        phase: 'REVEAL',
        themeCard: 'sun',
        revealResult: {
          questionerId: 'p-2',
          questionerName: 'Player 2',
          questionedId: 'p-1',
          questionedName: 'Player 1',
          questionSucceeded: true,
          penalizedPlayerId: 'p-1',
          penalizedPlayerName: 'Player 1',
          wasAutoQuestion: false,
          revealedCards: [{ id: 'moon-1', kind: 'moon', matchesTheme: false }],
        },
      },
      realFuseByPlayerId: { 'p-1': 2, 'p-2': 0 },
    };

    const inPenalty = advanceToFusePenalty(readyForReveal, 2000);
    expect(inPenalty.room.phase).toBe('PENALTY_FUSE');

    // Cut safe wire 0 -> player survives with 2/3 fuses remaining
    const afterSafe = cutTrickstersFuse(inPenalty, 'p-1', 0, 3000);
    expect(afterSafe.room.phase).toBe('ROUND_END');
    expect(afterSafe.room.fuseState?.exploded).toBe(false);
    expect(afterSafe.room.players.find((p) => p.id === 'p-1')?.fusesCut).toBe(1);

    // Cut real live wire 2 -> BOOM, p-1 eliminated & p-2 wins!
    // Rejects re-cutting an already-cut wire across rounds (3/3 -> 2/3 persisted!)
    const reDealt = dealTrickstersRound(afterSafe, () => 0.0, 3500);
    expect(reDealt.room.cutWiresByPlayerId?.['p-1']).toEqual([0]);
    const assigned = assignRealFuses(reDealt.room.players, {}, reDealt.room.cutWiresByPlayerId, () => 0.0);
    expect(assigned['p-1']).not.toBe(0);

    const retryPenalty: TrickstersEngineSnapshot = {
      ...reDealt,
      room: {
        ...reDealt.room,
        phase: 'PENALTY_FUSE',
        fuseState: {
          targetPlayerId: 'p-1',
          targetPlayerName: 'Player 1',
          cutWireIndices: [0],
          exploded: false,
          lastCutIndex: 0,
        },
      },
      realFuseByPlayerId: { 'p-1': 2, 'p-2': 0 },
    };
    expect(() => cutTrickstersFuse(retryPenalty, 'p-1', 0, 3600)).toThrow(/already been cut/i);

    const afterBoom = cutTrickstersFuse(retryPenalty, 'p-1', 2, 4000);
    expect(afterBoom.room.phase).toBe('GAME_OVER');
    expect(afterBoom.room.fuseState?.exploded).toBe(true);
    expect(afterBoom.room.winnerPlayerId).toBe('p-2');
    expect(afterBoom.room.players.find((p) => p.id === 'p-1')?.isEliminated).toBe(true);
    expect(afterBoom.room.players.find((p) => p.id === 'p-1')?.isSpectating).toBe(true);

    // Match again with 2 players returns cleanly to MATCHMAKING (min 3 to auto-deal!)
    const rematchTwo = resetTrickstersMatch(afterBoom, () => 0.2, 5000);
    expect(rematchTwo.room.phase).toBe('MATCHMAKING');
    expect(rematchTwo.room.cutWiresByPlayerId).toEqual({});
    expect(rematchTwo.room.winnerPlayerId).toBeNull();
    expect(rematchTwo.room.players.every((p) => p.fusesCut === 0 && !p.isEliminated && !p.isSpectating)).toBe(true);

    // Match again with 3 players auto-deals a fresh round cleanly!
    const rematchThree = resetTrickstersMatch(makeSnapshot(makeSeats(3)), () => 0.2, 5500);
    expect(rematchThree.room.phase).toBe('TURN_ACTIVE');
    expect(rematchThree.room.roundNumber).toBe(1);
    expect(rematchThree.room.players.every((p) => p.handCount === 5)).toBe(true);

    // SFX gain respects Game effect slider (0 = muted)
    expect(getTrickstersSfxCue('safe_cut', 0)).toEqual({ shouldPlay: false, event: 'safe_cut', gain: 0 });
    expect(getTrickstersSfxCue('explosion', 75)).toEqual({ shouldPlay: true, event: 'explosion', gain: 0.75 });
  });

  it('wires zero mock bots in production container and deletes empty table cleanly on leave', async () => {
    const store = new Map<string, Record<string, unknown>>();
    const deletedPaths: string[] = [];
    const container = createServiceContainer(
      {
        firebase: {
          auth: {
            getCurrentUser: () => null,
            signInAnonymously: async () => ({
              uid: 'u1',
              isAnonymous: true,
              email: null,
              phoneNumber: null,
              displayName: 'Host',
            }),
            signInWithGoogleIdToken: async () => ({
              uid: 'u1',
              isAnonymous: false,
              email: 'a@b.com',
              phoneNumber: null,
              displayName: 'Host',
            }),
            getIdToken: async () => 'tok',
            deleteCurrentUser: async () => undefined,
            signOut: async () => undefined,
          },
          firestore: {
            getDoc: async <T extends Record<string, unknown>>(p: string) =>
              (store.get(p) as T | undefined) ?? null,
            setDoc: async (p, d, merge) => {
              store.set(p, merge ? { ...(store.get(p) ?? {}), ...d } : d);
            },
            deleteDoc: async (p) => {
              deletedPaths.push(p);
              store.delete(p);
            },
            queryCollection: async () => [],
            onDocSnapshot: () => () => undefined,
          },
        },
      },
      false,
    );

    expect(container.tricksters).toBeInstanceOf(FirebaseTrickstersCafeService);
    const created = await container.tricksters!.matchOrCreateRoom(
      'standard',
      {
        id: 'u1',
        displayName: 'Host',
        avatarId: 'av-sky',
        rank: 'Gold',
        level: 2,
        hatId: 'fedora',
      },
      false,
    );
    expect(created.players).toHaveLength(1);
    expect(created.maxPlayers).toBe(4);
    expect(created.phase).toBe('MATCHMAKING');

    await container.tricksters!.leaveRoom(created.roomId, 'u1');
    expect(deletedPaths).toContain(`tricksters_rooms/${created.roomId}`);
  });

  it('ships valid RIFF/WAVE BGM and SFX files and safe orientation/audio/haptics controllers', async () => {
    const audioDir = path.resolve(__dirname, '../../assets/audio');
    const expectedFiles = [
      'bgm_cafe.wav',
      'sfx_deal.wav',
      'sfx_flip.wav',
      'sfx_play.wav',
      'sfx_question.wav',
      'sfx_wire_cut.wav',
      'sfx_explosion.wav',
      'sfx_timer.wav',
      'sfx_button.wav',
    ];
    for (const file of expectedFiles) {
      const full = path.join(audioDir, file);
      expect(fs.existsSync(full)).toBe(true);
      const buf = fs.readFileSync(full);
      expect(buf.length).toBeGreaterThan(44);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WAVE');
    }

    await expect(trickstersAudio.init(50, 75)).resolves.toBeUndefined();
    trickstersAudio.setMusicVolume(25);
    trickstersAudio.setSfxVolume(0);
    expect(() => trickstersAudio.playSfx('explosion')).not.toThrow();
    trickstersAudio.dispose();

    expect(() => triggerTrickstersHaptic('explosion', true)).not.toThrow();
    expect(await lockTrickstersLandscape()).toBe(false);
    expect(await restorePortraitOrientation()).toBe(false);

    const appJson = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, '../../app.json'), 'utf8'),
    ) as { expo: { orientation: string; plugins: unknown[] } };
    expect(appJson.expo.orientation).toBe('portrait');
    const pluginNames = appJson.expo.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    expect(pluginNames).toContain('expo-audio');
    expect(pluginNames).toContain('expo-screen-orientation');
  });

  it('enforces min 3 / max 4 players to start, relative 3D seating, look-around clamping, camera shake, and gifts', async () => {
    expect(TRICKSTERS_CONSTANTS.minPlayersToStart).toBe(3);
    expect(TRICKSTERS_CONSTANTS.maxPlayers).toBe(4);
    expect(TRICKSTERS_GIFTS.map((g) => g.costCoins)).toEqual([1, 1, 100]);

    // Relative seating always places local player at South with zero missing/overlapping slots
    const four = getRelativeSeatLayout(makeSeats(4), 'p-2');
    expect(four.map((e) => [e.seat.id, e.slot])).toEqual([
      ['p-2', 'south'],
      ['p-3', 'west'],
      ['p-4', 'north'],
      ['p-1', 'east'],
    ]);
    const three = getRelativeSeatLayout(makeSeats(3), 'p-1');
    expect(three.map((e) => [e.seat.id, e.slot])).toEqual([
      ['p-1', 'south'],
      ['p-2', 'west'],
      ['p-3', 'east'],
    ]);
    const two = getRelativeSeatLayout(makeSeats(2), 'p-2');
    expect(two.map((e) => [e.seat.id, e.slot])).toEqual([
      ['p-2', 'south'],
      ['p-1', 'north'],
    ]);

    // Look-around angles clamp cleanly inside preset bounds & shake activates on explosion
    const overDrag = applyCameraDragDelta(ZERO_LOOK_ANGLES, -5000, 5000, 'pov');
    expect(overDrag.yawRad).toBe(LOOK_LIMITS.pov.maxYawRad);
    expect(overDrag.pitchRad).toBe(LOOK_LIMITS.pov.maxPitchRad);
    expect(clampCameraAngles({ yawRad: -9, pitchRad: -9 }, 'spectator').yawRad).toBe(
      -LOOK_LIMITS.spectator.maxYawRad,
    );

    const presets = ['loading', 'lounge', 'matchmaking', 'pov', 'penalty', 'spectator'] as const;
    for (const preset of presets) {
      const pose = computeCameraPose(preset, ZERO_LOOK_ANGLES, 1.2, false);
      expect(pose.position.every(Number.isFinite)).toBe(true);
      expect(pose.lookAt.every(Number.isFinite)).toBe(true);
    }
    const calm = computeCameraPose('penalty', ZERO_LOOK_ANGLES, 2.5, false);
    const boom = computeCameraPose('penalty', ZERO_LOOK_ANGLES, 2.5, true);
    expect(boom.position).not.toEqual(calm.position);

    // FirebaseTrickstersCafeService rejects starting with 2 players and allows 3 players
    const store = new Map<string, Record<string, unknown>>();
    const svc = new FirebaseTrickstersCafeService({
      getDoc: async <T extends Record<string, unknown>>(p: string) =>
        (store.get(p) as T | undefined) ?? null,
      setDoc: async (p, d, merge) => {
        store.set(p, merge ? { ...(store.get(p) ?? {}), ...d } : d);
      },
      deleteDoc: async (p) => {
        store.delete(p);
      },
      queryCollection: async <T extends Record<string, unknown>>() =>
        Array.from(store.entries())
          .filter(([k]) => !k.includes('/engine/'))
          .map(([k, v]) => ({ id: k.replace('tricksters_rooms/', ''), data: v as T })),
      onDocSnapshot: () => () => undefined,
    });
    const room = await svc.matchOrCreateRoom(
      'standard',
      { id: 'u1', displayName: 'One', avatarId: 'av-sky', rank: 'Gold', level: 1, gender: 'male', hatId: 'fedora' },
      false,
    );
    await svc.joinRoomByCode(room.roomCode, {
      id: 'u2',
      displayName: 'Two',
      avatarId: 'av-mint',
      rank: 'Silver',
      level: 1,
      gender: 'female',
      hatId: 'visor',
    });
    await expect(svc.startRound(room.roomId, 'u1')).rejects.toThrow(/at least 3/i);

    await svc.joinRoomByCode(room.roomCode, {
      id: 'u3',
      displayName: 'Three',
      avatarId: 'av-coral',
      rank: 'Bronze',
      level: 1,
      gender: 'male',
      hatId: 'crown',
    });
    const started = await svc.startRound(room.roomId, 'u1');
    expect(started.phase).toBe('TURN_ACTIVE');
    expect(started.players).toHaveLength(3);

    await svc.sendTableGift(room.roomId, {
      senderId: 'u1',
      senderName: 'One',
      targetId: 'u2',
      targetName: 'Two',
      giftId: 'flower',
      costCoins: 50,
    });
    const afterGift = store.get(`tricksters_rooms/${room.roomId}`) as { lastGift?: { giftId: string; targetName: string } };
    expect(afterGift.lastGift?.giftId).toBe('flower');
    expect(afterGift.lastGift?.targetName).toBe('Two');

    // Mid-match departure by active player advances turn instead of stalling; dropping to 1 survivor crowns GAME_OVER
    const activeTurnId = started.activeTurnPlayerId!;
    await svc.leaveRoom(room.roomId, activeTurnId);
    const afterOneLeft = store.get(`tricksters_rooms/${room.roomId}`) as {
      phase: string;
      activeTurnPlayerId: string | null;
      players: Array<{ id: string }>;
    };
    expect(afterOneLeft.phase).toBe('TURN_ACTIVE');
    expect(afterOneLeft.activeTurnPlayerId).not.toBe(activeTurnId);

    await svc.leaveRoom(room.roomId, afterOneLeft.players[0].id);
    const afterTwoLeft = store.get(`tricksters_rooms/${room.roomId}`) as {
      phase: string;
      winnerPlayerId: string | null;
      players: Array<{ id: string }>;
    };
    expect(afterTwoLeft.phase).toBe('GAME_OVER');
    expect(afterTwoLeft.winnerPlayerId).toBe(afterTwoLeft.players[0].id);

    // Server-authoritative boundary reports client_coordinated mode cleanly by default
    expect(svc.getAuthorityMode()).toBe('client_coordinated');
  });
});
