import { MockGameEngineService, MockGameRoomService } from '@/services/mock';

async function setupRoom(playerCount: number, rng: () => number = () => 0.1) {
  const roomService = new MockGameRoomService();
  const engine = new MockGameEngineService(roomService, rng);
  const room = await roomService.createRoom({
    mode: playerCount === 6 ? 'quick' : 'custom',
    isPrivate: false,
    entryFee: 0,
    targetPlayerCount: playerCount,
    host: {
      id: 'player-local-1',
      playerTag: 'SPY-1001',
      displayName: 'You',
      avatarId: 'av-sky',
      badgeId: 'bd-mic',
      rank: 'Gold',
      level: 1,
    },
  });
  await roomService.setPlayerReady(room.roomId, 'player-local-1', true);
  return { roomService, engine, roomId: room.roomId, players: room.players };
}

describe('Blind Spy & Secret Word Privacy', () => {
  it('never leaks secret words or spy identity in public GameRoomService state', async () => {
    const { roomService, engine, roomId, players } = await setupRoom(6, () => 0.2);

    await engine.startCategoryVote(roomId, 'player-local-1');
    const publicAfterVote = await engine.castCategoryVote(roomId, 'player-local-1', 'food');
    expect(publicAfterVote.phase).toBe('WORD_REVEAL');

    const serialized = JSON.stringify(publicAfterVote);
    expect(serialized).not.toContain('spyPlayerId');
    expect(serialized).not.toContain('isSpy');
    expect(serialized).not.toContain('assignedWord');
    expect(serialized).not.toContain('civilianWord');
    expect(serialized).not.toContain('spyWord');
    expect(publicAfterVote.results).toBeNull();

    for (const player of players) {
      const priv = engine.getPrivateState(roomId, player.id);
      expect(priv).not.toBeNull();
      expect(serialized).not.toContain(priv!.assignedWord);
    }

    await engine.beginDiscussion(roomId);
    const duringDiscussion = JSON.stringify(roomService.getRoomState(roomId));
    for (const player of players) {
      const priv = engine.getPrivateState(roomId, player.id);
      expect(duringDiscussion).not.toContain(priv!.assignedWord);
    }
  });

  it('gives the Spy a closely related word WITHOUT disclosing role in 3-player & 6-player rooms', async () => {
    for (const count of [3, 6]) {
      const { engine, roomId, players } = await setupRoom(count, () => 0.0);
      expect(players).toHaveLength(count);

      await engine.startCategoryVote(roomId, 'player-local-1');
      await engine.castCategoryVote(roomId, 'player-local-1', 'food');

      const assignedWords: string[] = [];
      for (const player of players) {
        const priv = engine.getPrivateState(roomId, player.id);
        expect(priv).not.toBeNull();
        expect(Object.keys(priv!).sort()).toEqual([
          'assignedWord',
          'categoryId',
          'playerId',
          'roomId',
          'roundNumber',
        ]);
        expect('isSpy' in priv!).toBe(false);
        expect('role' in priv!).toBe(false);
        expect(priv!.assignedWord).not.toBeNull();
        assignedWords.push(priv!.assignedWord!);
      }

      const freq = new Map<string, number>();
      for (const word of assignedWords) {
        freq.set(word, (freq.get(word) ?? 0) + 1);
      }
      expect(freq.size).toBe(2);
      expect([...freq.values()].sort()).toEqual([1, count - 1]);
    }
  });

  it('locks category vote so a player cannot overwrite their vote', async () => {
    const { roomService, engine, roomId, players } = await setupRoom(4, () => 0.4);
    await engine.startCategoryVote(roomId, 'player-local-1');
    // Reset one bot's pre-vote flag by checking directly on a 4-player room where local vote ends instantly -> verify locked in WORD_REVEAL
    const afterFirst = await engine.castCategoryVote(roomId, 'player-local-1', 'food');
    expect(afterFirst.phase).toBe('WORD_REVEAL');
    expect(players).toHaveLength(4);
    await expect(
      engine.castCategoryVote(roomId, 'player-local-1', 'nature'),
    ).rejects.toThrow(/Cannot vote for a category during WORD_REVEAL/i);
    expect(roomService.getRoomState(roomId)?.categoryVoteCounts).toEqual(
      afterFirst.categoryVoteCounts,
    );
  });

  it('prevents self-voting and reveals all words & XP ONLY in RESULTS', async () => {
    const { engine, roomId, players } = await setupRoom(3, () => 0.15);
    await engine.startCategoryVote(roomId, 'player-local-1');
    await engine.castCategoryVote(roomId, 'player-local-1', 'desi_culture');
    await engine.beginDiscussion(roomId);
    await engine.beginPlayerVote(roomId);

    await expect(
      engine.castPlayerVote(roomId, 'player-local-1', 'player-local-1'),
    ).rejects.toThrow(/cannot vote for themselves/i);

    await engine.castPlayerVote(roomId, 'player-local-1', players[1].id);
    const { room, results } = await engine.finalizePlayerVote(roomId, 'player-local-1');

    expect(room.phase).toBe('RESULTS');
    expect(results.playerReveals).toHaveLength(3);
    expect(results.playerReveals.filter((p) => p.isSpy)).toHaveLength(1);
    expect(results.civilianWord).not.toBe(results.spyWord);
    expect(results.localPlayerXpEarned).toBeGreaterThanOrEqual(40);
  });
});
