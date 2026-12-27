import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_HIDE_AND_SEEK_COOLDOWNS,
  DEFAULT_HIDE_AND_SEEK_SETTINGS,
  HIDE_AND_SEEK_CONSTANTS,
  HIDE_AND_SEEK_HOSPITAL_SPAWNS,
  HIDE_AND_SEEK_JOIN_SPAWNS,
  HOSPITAL_OBSTACLES,
  LOBBY_OBSTACLES,
  HIDE_AND_SEEK_OVERVIEW_SLIDES,
  advanceHideAndSeekPhase,
  assignHideAndSeekRoles,
  clampHideAndSeekPosition,
  computeMidGameExitPenalty,
  countRemainingHiders,
  createHideAndSeekPlayer,
  createHideAndSeekRoom,
  cycleSpectatorTarget,
  formatMatchClock,
  performSeekerAttack,
  resolvePlayerTrailColorHex,
  rotatePlayerProp,
  toggleRoomPublicPrivate,
  toggleTransformProp,
  triggerCounterAbility,
  triggerXrayVision,
} from '@/domain/hideAndSeek';
import {
  STALE_LOBBY_TIMEOUT_MS,
  resolveBackgroundPresenceAction,
  shouldPromptRejoinRoom,
} from '@/domain/matchPresence';
import { FirebaseHideAndSeekService, type FirestoreDriver } from '@/services/firebase';
import { hideAndSeekAudio } from '@/services/hideAndSeek/hideAndSeekAudio';
import { createServiceContainer } from '@/services/ServiceContainer';
import type { HideAndSeekRoomState } from '@/types/hideAndSeek';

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

function make4PlayerRoom(): HideAndSeekRoomState {
  const base = createHideAndSeekRoom(
    'hs-1',
    'SEEK24',
    '244',
    { id: 'u1', displayName: 'Host', avatarId: 'av-sky', rank: 'Gold', level: 2 },
    true,
    1000,
  );
  return {
    ...base,
    players: [
      ...base.players,
      createHideAndSeekPlayer(
        { id: 'u2', displayName: 'Asha', avatarId: 'av-mint', rank: 'Bronze', level: 1 },
        1,
        false,
        1000,
      ),
      createHideAndSeekPlayer(
        { id: 'u3', displayName: 'Ravi', avatarId: 'av-gold', rank: 'Silver', level: 3 },
        2,
        false,
        1000,
      ),
      createHideAndSeekPlayer(
        { id: 'u4', displayName: 'Neha', avatarId: 'av-coral', rank: 'Gold', level: 4 },
        3,
        false,
        1000,
      ),
    ],
  };
}

describe('3D Hide and Seek — Domain, Rules & Mechanics', () => {
  it('defines 5 parchment Game Overview slides and toggles Public/Private cleanly', () => {
    expect(HIDE_AND_SEEK_OVERVIEW_SLIDES).toHaveLength(5);
    expect(HIDE_AND_SEEK_OVERVIEW_SLIDES[0].caption).toMatch(/two teams: Hiders and Seekers/i);
    expect(HIDE_AND_SEEK_OVERVIEW_SLIDES[4].caption).toMatch(/limited attack frequency/i);

    const room = make4PlayerRoom();
    expect(room.isPublic).toBe(true);
    const priv = toggleRoomPublicPrivate(room);
    expect(priv.isPublic).toBe(false);
    expect(toggleRoomPublicPrivate(priv).isPublic).toBe(true);
  });

  it('rejects <3 players, assigns roles, and steps cleanly role_intro -> hiding (00:18) -> searching (02:59) -> game_over', () => {
    const solo = createHideAndSeekRoom(
      'hs-solo',
      'SOLO11',
      '101',
      { id: 'u1', displayName: 'Solo', avatarId: 'av-sky', rank: 'Bronze', level: 1 },
      true,
      0,
    );
    expect(() => assignHideAndSeekRoles(solo)).toThrow(/at least 3/);

    const started = assignHideAndSeekRoles(make4PlayerRoom(), () => 0.1, 1000);
    expect(started.phase).toBe('role_intro');
    const seekers = started.players.filter((p) => p.role === 'seeker');
    const hiders = started.players.filter((p) => p.role === 'hider');
    expect(seekers).toHaveLength(1);
    expect(hiders).toHaveLength(3);

    const hiding = advanceHideAndSeekPhase(started, 5000);
    expect(hiding.phase).toBe('hiding');
    expect(formatMatchClock(HIDE_AND_SEEK_CONSTANTS.hidingDurationSeconds)).toBe('00:18');

    const searching = advanceHideAndSeekPhase(hiding, 23000);
    expect(searching.phase).toBe('searching');
    expect(formatMatchClock(HIDE_AND_SEEK_CONSTANTS.searchingDurationSeconds)).toBe('02:59');

    const ended = advanceHideAndSeekPhase(searching, 210000);
    expect(ended.phase).toBe('game_over');
    expect(ended.winnerTeam).toBe('hiders');
  });

  it('transforms hiders into props with 3s cooldown and rotates cleanly by ±45°', () => {
    const searching = advanceHideAndSeekPhase(
      advanceHideAndSeekPhase(assignHideAndSeekRoles(make4PlayerRoom(), () => 0.0, 1000), 5000),
      23000,
    );
    const hider = searching.players.find((p) => p.role === 'hider')!;

    const t1 = toggleTransformProp(searching, hider.id, DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 30000);
    expect(t1.ok).toBe(true);
    expect(t1.propKind).toBe('trash_bin');

    // Cooldown rejects immediate second toggle
    const blocked = toggleTransformProp(t1.room, hider.id, t1.cooldowns, 31000);
    expect(blocked.ok).toBe(false);

    // After 3s switches to office_chair
    const t2 = toggleTransformProp(t1.room, hider.id, t1.cooldowns, 33500);
    expect(t2.ok).toBe(true);
    expect(t2.propKind).toBe('office_chair');

    // Rotate ±45°
    const rotRight = rotatePlayerProp(t2.room, hider.id, 45);
    expect(rotRight.players.find((p) => p.id === hider.id)?.propRotationDeg).toBe(45);
    const rotLeft = rotatePlayerProp(rotRight, hider.id, -90);
    expect(rotLeft.players.find((p) => p.id === hider.id)?.propRotationDeg).toBe(315);
  });

  it('supports X-ray Vision (10s CD), Counter stun (3s), Seeker elimination + kill feed + Hider Remaining', () => {
    let room = advanceHideAndSeekPhase(
      advanceHideAndSeekPhase(assignHideAndSeekRoles(make4PlayerRoom(), () => 0.0, 1000), 5000),
      23000,
    );
    const seeker = room.players.find((p) => p.role === 'seeker')!;
    const hiders = room.players.filter((p) => p.role === 'hider');
    const hiderA = hiders[0];

    // Move hiderA right next to seeker
    room = {
      ...room,
      players: room.players.map((p) =>
        p.id === hiderA.id ? { ...p, position: { x: seeker.position.x + 1.2, y: 0, z: seeker.position.z } } : p,
      ),
    };

    const xr = triggerXrayVision(room, hiderA.id, DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 40000);
    expect(xr.ok).toBe(true);
    expect(xr.detectedIds).toContain(seeker.id);
    expect(triggerXrayVision(xr.room, hiderA.id, xr.cooldowns, 42000).ok).toBe(false);

    const ctr = triggerCounterAbility(xr.room, hiderA.id, DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 40000);
    expect(ctr.ok).toBe(true);
    expect(ctr.stunnedSeekerId).toBe(seeker.id);
    // Stunned seeker cannot attack yet
    expect(performSeekerAttack(ctr.room, seeker.id, hiderA.id, undefined, 41000).ok).toBe(false);

    // After stun expires -> eliminates hiderA, updates killFeed & remaining count
    const atk = performSeekerAttack(ctr.room, seeker.id, hiderA.id, DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 44500);
    expect(atk.ok).toBe(true);
    expect(atk.eliminatedPlayerId).toBe(hiderA.id);
    expect(atk.room.killFeed).toHaveLength(1);
    expect(atk.room.killFeed[0].attackerName).toBe(seeker.displayName);
    expect(atk.room.killFeed[0].victimName).toBe(hiderA.displayName);
    expect(countRemainingHiders(atk.room)).toEqual({ remaining: 2, total: 3 });

    // Missed attack reduces attackAttemptsLeft
    const miss = performSeekerAttack(atk.room, seeker.id, undefined, undefined, 50000);
    expect(miss.eliminatedPlayerId).toBeNull();
    expect(miss.room.players.find((p) => p.id === seeker.id)?.attackAttemptsLeft).toBe(
      HIDE_AND_SEEK_CONSTANTS.seekerMaxAttempts - 1,
    );
  });

  it('cycles spectator targets, enforces wall clamps, settings defaults, and mid-game 10-Gold exit penalty', () => {
    expect(cycleSpectatorTarget(['u2', 'u3', 'u4'], 'u2', 'next')).toBe('u3');
    expect(cycleSpectatorTarget(['u2', 'u3', 'u4'], 'u2', 'prev')).toBe('u4');
    expect(cycleSpectatorTarget([], null, 'next')).toBeNull();

    const clampedLobby = clampHideAndSeekPosition({ x: 30, y: 0, z: -20 }, false);
    expect(clampedLobby.x).toBeLessThanOrEqual(HIDE_AND_SEEK_CONSTANTS.lobbyHalfX);
    const clampedBar = clampHideAndSeekPosition({ x: 6, y: 0, z: -4.2 }, false);
    expect(
      LOBBY_OBSTACLES.every(
        (b) =>
          clampedBar.x <= b.minX ||
          clampedBar.x >= b.maxX ||
          clampedBar.z <= b.minZ ||
          clampedBar.z >= b.maxZ,
      ),
    ).toBe(true);

    // Every hospital bed, wheelchair, water cooler, and restroom stall fixture rejects clipping
    for (const insidePoint of [
      { x: -8.8, y: 0, z: -6.0 },
      { x: -8.8, y: 0, z: 2.0 },
      { x: 3.8, y: 0, z: 6.2 },
      { x: 2.8, y: 0, z: -10.6 },
      { x: 10.2, y: 0, z: -3.5 },
    ]) {
      const resolved = clampHideAndSeekPosition(insidePoint, true);
      expect(
        HOSPITAL_OBSTACLES.every(
          (b) =>
            resolved.x <= b.minX ||
            resolved.x >= b.maxX ||
            resolved.z <= b.minZ ||
            resolved.z >= b.maxZ,
        ),
      ).toBe(true);
    }

    // Every spawn coordinate sits safely outside every obstacle AABB
    for (const sp of HIDE_AND_SEEK_JOIN_SPAWNS) {
      expect(clampHideAndSeekPosition(sp, false)).toEqual(sp);
    }
    for (const sp of [...HIDE_AND_SEEK_HOSPITAL_SPAWNS.hider, ...HIDE_AND_SEEK_HOSPITAL_SPAWNS.seeker]) {
      expect(clampHideAndSeekPosition(sp, true)).toEqual(sp);
    }

    expect(DEFAULT_HIDE_AND_SEEK_SETTINGS).toEqual({
      cameraSensitivity: 55,
      bgmVolume: 50,
      sfxVolume: 75,
    });

    expect(computeMidGameExitPenalty('lobby', 25)).toEqual({
      penaltyCoins: 0,
      nextBalance: 25,
      isMidGame: false,
    });
    expect(computeMidGameExitPenalty('searching', 25)).toEqual({
      penaltyCoins: 10,
      nextBalance: 15,
      isMidGame: true,
    });
    expect(computeMidGameExitPenalty('hiding', 4)).toEqual({
      penaltyCoins: 10,
      nextBalance: 0,
      isMidGame: true,
    });
  });
});

describe('3D Hide and Seek — Presence, Rejoin, Firestore Service & Assets', () => {
  it('auto-kicks on lobby/game_over close, keeps active match seat + rejoins, and prunes stale ghosts', async () => {
    expect(resolveBackgroundPresenceAction('hide_and_seek', 'lobby')).toBe('auto_kick');
    expect(resolveBackgroundPresenceAction('hide_and_seek', 'game_over')).toBe('auto_kick');
    for (const p of ['role_intro', 'hiding', 'searching', 'spectating']) {
      expect(resolveBackgroundPresenceAction('hide_and_seek', p)).toBe('keep_and_rejoin');
    }

    const { firestore, store, deleted } = makeMemoryFirestore();
    const svc = new FirebaseHideAndSeekService(firestore);
    const created = await svc.matchOrCreateRoom(
      { id: 'u1', displayName: 'Host', avatarId: 'av-sky', rank: 'Gold', level: 1 },
      true,
    );
    expect(created.phase).toBe('lobby');

    // Inject stale ghost seat -> heartbeat prunes it
    const raw = store.get(`hide_and_seek_rooms/${created.roomId}`) as unknown as HideAndSeekRoomState;
    store.set(`hide_and_seek_rooms/${created.roomId}`, {
      ...raw,
      players: [
        { ...raw.players[0], lastSeenAt: Date.now() },
        createHideAndSeekPlayer(
          { id: 'ghost-1', displayName: 'Ghost', avatarId: 'av-mint', rank: 'Bronze', level: 1 },
          1,
          false,
          Date.now() - (STALE_LOBBY_TIMEOUT_MS + 5_000),
        ),
      ],
    });
    await svc.sendHeartbeat(created.roomId, 'u1');
    const afterHb = await svc.fetchRoomForRejoin(created.roomId);
    expect(afterHb?.players.map((p) => p.id)).toEqual(['u1']);

    // Active match rejoin prompt validation
    store.set(`hide_and_seek_rooms/${created.roomId}`, {
      ...afterHb,
      phase: 'searching',
    } as Record<string, unknown>);
    const activeRemote = await svc.fetchRoomForRejoin(created.roomId);
    expect(
      shouldPromptRejoinRoom(
        {
          game: 'hide_and_seek',
          roomId: created.roomId,
          roomCode: created.roomCode,
          playerId: 'u1',
          phase: 'searching',
          savedAt: Date.now(),
        },
        activeRemote,
      ),
    ).toBe(true);

    // Leaving empty room deletes doc cleanly
    await svc.leaveRoom(created.roomId, 'u1');
    expect(deleted).toContain(`hide_and_seek_rooms/${created.roomId}`);
  });

  it('enforces edge-case guards: seeker cannot transform, exhausted attempts block attacks, last elimination crowns seekers', () => {
    const lobby = make4PlayerRoom();
    expect(
      toggleTransformProp(lobby, 'u1', DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 1000).ok,
    ).toBe(false);

    let room = advanceHideAndSeekPhase(
      advanceHideAndSeekPhase(assignHideAndSeekRoles(lobby, () => 0.0, 1000), 5000),
      23000,
    );
    const seeker = room.players.find((p) => p.role === 'seeker')!;
    const hiders = room.players.filter((p) => p.role === 'hider');

    // Seeker cannot transform or counter
    expect(
      toggleTransformProp(room, seeker.id, DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 25000).ok,
    ).toBe(false);
    expect(
      triggerCounterAbility(room, seeker.id, DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 25000).ok,
    ).toBe(false);

    // Exhausted seeker attempts cannot attack
    const exhausted: HideAndSeekRoomState = {
      ...room,
      players: room.players.map((p) =>
        p.id === seeker.id ? { ...p, attackAttemptsLeft: 0 } : p,
      ),
    };
    expect(performSeekerAttack(exhausted, seeker.id, hiders[0].id, undefined, 26000).ok).toBe(false);

    // Eliminating all hiders ends match and crowns Seekers
    for (let i = 0; i < hiders.length; i += 1) {
      const h = hiders[i];
      room = {
        ...room,
        players: room.players.map((p) =>
          p.id === h.id ? { ...p, position: { ...seeker.position } } : p,
        ),
      };
      const res = performSeekerAttack(room, seeker.id, h.id, undefined, 30000 + i * 3000);
      expect(res.ok).toBe(true);
      room = res.room;
    }
    expect(room.phase).toBe('game_over');
    expect(room.winnerTeam).toBe('seekers');
    expect(countRemainingHiders(room)).toEqual({ remaining: 0, total: 3 });

    // Counter out of range returns stunnedSeekerId=null cleanly
    const farRoom = advanceHideAndSeekPhase(
      advanceHideAndSeekPhase(assignHideAndSeekRoles(make4PlayerRoom(), () => 0.0, 1000), 5000),
      23000,
    );
    const farHider = farRoom.players.find((p) => p.role === 'hider')!;
    const outOfRange = triggerCounterAbility(farRoom, farHider.id, DEFAULT_HIDE_AND_SEEK_COOLDOWNS, 25000);
    expect(outOfRange.ok).toBe(true);
    expect(outOfRange.stunnedSeekerId).toBeNull();
    expect(outOfRange.cooldowns.counterReadyAtMs).toBeGreaterThan(25000);
  });

  it('keeps mock-mode hideAndSeek null (zero fake bots), ships all 9 WAVs + 3 JPGs, and exposes safe audio controls', () => {
    const mockContainer = createServiceContainer({}, true);
    expect(mockContainer.hideAndSeek).toBeNull();

    const root = path.resolve(__dirname, '../..');
    for (const file of [
      'assets/audio/hs_bgm_suspense.wav',
      'assets/audio/hs_sfx_click.wav',
      'assets/audio/hs_sfx_footstep.wav',
      'assets/audio/hs_sfx_transform.wav',
      'assets/audio/hs_sfx_xray.wav',
      'assets/audio/hs_sfx_counter.wav',
      'assets/audio/hs_sfx_alert.wav',
      'assets/audio/hs_sfx_eliminate.wav',
      'assets/audio/hs_sfx_tick.wav',
      'assets/images/hs_hub_banner.jpg',
      'assets/images/hs_lobby_bg.jpg',
      'assets/images/hs_hospital_bg.jpg',
    ]) {
      expect(fs.existsSync(path.join(root, file))).toBe(true);
    }

    expect(() => {
      hideAndSeekAudio.setBgmVolume(0);
      hideAndSeekAudio.setSfxVolume(80);
      hideAndSeekAudio.setSpeakerMuted(true);
      hideAndSeekAudio.playSfx('transform');
      hideAndSeekAudio.dispose();
    }).not.toThrow();
  });

  it('resolves winnerTeam cleanly if the sole seeker departs mid-match', async () => {
    const { firestore, store } = makeMemoryFirestore();
    const svc = new FirebaseHideAndSeekService(firestore);
    const room = await svc.matchOrCreateRoom(
      { id: 'h1', displayName: 'One', avatarId: 'av-sky', rank: 'Gold', level: 1 },
      true,
    );
    await svc.joinRoomByCode(room.roomCode, {
      id: 'h2',
      displayName: 'Two',
      avatarId: 'av-mint',
      rank: 'Silver',
      level: 1,
    });
    await svc.joinRoomByCode(room.roomCode, {
      id: 'h3',
      displayName: 'Three',
      avatarId: 'av-coral',
      rank: 'Bronze',
      level: 1,
    });
    const started = await svc.startMatch(room.roomId, 'h1');
    const seeker = started.players.find((p) => p.role === 'seeker')!;
    await svc.leaveRoom(room.roomId, seeker.id);
    const afterLeave = store.get(`hide_and_seek_rooms/${room.roomId}`) as {
      phase: string;
      winnerTeam: string | null;
    };
    expect(afterLeave.phase).toBe('game_over');
    expect(afterLeave.winnerTeam).toBe('hiders');
  });

  it('merges concurrent playerPosMap updates without overwriting sibling player positions', async () => {
    const { firestore, store } = makeMemoryFirestore();
    const deepMergeSetDoc = firestore.setDoc.bind(firestore);
    firestore.setDoc = async (p, d, merge) => {
      const existing = store.get(p) ?? {};
      if (merge && d.playerPosMap && typeof d.playerPosMap === 'object') {
        const prevMap = (existing.playerPosMap ?? {}) as Record<string, unknown>;
        await deepMergeSetDoc(
          p,
          {
            ...d,
            playerPosMap: {
              ...prevMap,
              ...(d.playerPosMap as Record<string, unknown>),
            },
          },
          true,
        );
        return;
      }
      await deepMergeSetDoc(p, d, merge);
    };

    const svc = new FirebaseHideAndSeekService(firestore);
    const room = await svc.matchOrCreateRoom(
      { id: 'm1', displayName: 'One', avatarId: 'av-sky', rank: 'Gold', level: 1 },
      true,
    );
    await svc.joinRoomByCode(room.roomCode, {
      id: 'm2',
      displayName: 'Two',
      avatarId: 'av-mint',
      rank: 'Silver',
      level: 1,
    });

    await svc.syncPlayerTransform(room.roomId, 'm1', { x: -3.2, y: 0, z: 4.1 }, 0.5, true);
    await svc.syncPlayerTransform(room.roomId, 'm2', { x: 4.4, y: 0, z: -2.0 }, 1.2, false);

    const hydrated = await svc.fetchRoomForRejoin(room.roomId);
    expect(hydrated?.players.find((p) => p.id === 'm1')?.position).toEqual({ x: -3.2, y: 0, z: 4.1 });
    expect(hydrated?.players.find((p) => p.id === 'm2')?.position).toEqual({ x: 4.4, y: 0, z: -2.0 });
  });

  it('resolves per-player 3D footstep trail colors safely and locks core Hide & Seek timings', async () => {
    expect(HIDE_AND_SEEK_CONSTANTS.hidingDurationSeconds).toBe(18);
    expect(HIDE_AND_SEEK_CONSTANTS.searchingDurationSeconds).toBe(179);
    expect(formatMatchClock(HIDE_AND_SEEK_CONSTANTS.hidingDurationSeconds)).toBe('00:18');
    expect(formatMatchClock(HIDE_AND_SEEK_CONSTANTS.searchingDurationSeconds)).toBe('02:59');
    expect(HIDE_AND_SEEK_CONSTANTS.propRotationStepDeg).toBe(45);
    expect(HIDE_AND_SEEK_CONSTANTS.midGameLeavePenaltyCoins).toBe(10);

    expect(
      resolvePlayerTrailColorHex({ equippedCosmetics: { equippedTrailId: 'tr-frost' } }),
    ).toBe(0x38bdf8);
    expect(
      resolvePlayerTrailColorHex({ equippedCosmetics: { equippedTrailId: 'tr-flame' } }),
    ).toBe(0xf97316);
    expect(
      resolvePlayerTrailColorHex({ equippedCosmetics: { equippedTrailId: 'tr-spark' } }),
    ).toBe(0xfde047);
    // Forged or wrong-kind cosmetic ID falls back safely instead of tinting garbage
    expect(
      resolvePlayerTrailColorHex(
        { equippedCosmetics: { equippedTrailId: 'fr-royal' } },
        0x38bdf8,
      ),
    ).toBe(0x38bdf8);
    expect(
      resolvePlayerTrailColorHex({ equippedCosmetics: { equippedTrailId: 'bad-trail' } }),
    ).toBe(0xffffff);
  });
});
