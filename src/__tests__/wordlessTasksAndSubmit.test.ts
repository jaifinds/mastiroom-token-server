import {
  MILESTONE_CHESTS,
  TASK_DEFINITIONS,
  getTaskCurrentProgress,
  validateWordPairSubmission,
} from '@/domain';
import {
  MockCoinEconomyService,
  MockGameEngineService,
  MockGameRoomService,
} from '@/services/mock';

describe('Wordless Spy Mode Privacy', () => {
  it('assigns null (BLANK) to the Spy and a shared word to Civilians without leaking role', async () => {
    const roomService = new MockGameRoomService();
    const engine = new MockGameEngineService(roomService, () => 0.0);

    const room = await roomService.createRoom({
      mode: 'quick',
      isWordlessSpy: true,
      isPrivate: false,
      entryFee: 0,
      targetPlayerCount: 4,
      host: {
        id: 'player-local-1',
        playerTag: 'SPY-1001',
        displayName: 'You',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 2,
      },
    });
    expect(room.isWordlessSpy).toBe(true);

    await roomService.setPlayerReady(room.roomId, 'player-local-1', true);
    await engine.startCategoryVote(room.roomId, 'player-local-1');
    const publicState = await engine.castCategoryVote(room.roomId, 'player-local-1', 'food');
    expect(publicState.phase).toBe('WORD_REVEAL');

    const serialized = JSON.stringify(publicState);
    expect(serialized).not.toContain('spyPlayerId');
    expect(serialized).not.toContain('isSpy');

    const privateWords: Array<string | null> = [];
    for (const p of room.players) {
      const priv = engine.getPrivateState(room.roomId, p.id);
      expect(priv).not.toBeNull();
      expect('isSpy' in priv!).toBe(false);
      privateWords.push(priv!.assignedWord);
      if (priv!.assignedWord !== null) {
        expect(serialized).not.toContain(priv!.assignedWord);
      }
    }

    // Exactly 1 blank card (null) for the Spy, and 3 identical civilian words
    const blanks = privateWords.filter((w) => w === null);
    const nonBlanks = privateWords.filter((w): w is string => w !== null);
    expect(blanks).toHaveLength(1);
    expect(new Set(nonBlanks).size).toBe(1);
    expect(nonBlanks).toHaveLength(3);

    // Results reveal BLANK (No Word) cleanly
    await engine.beginDiscussion(room.roomId);
    await engine.beginPlayerVote(room.roomId);
    const { results } = await engine.finalizePlayerVote(room.roomId, 'player-local-1');
    expect(results.isWordlessSpy).toBe(true);
    expect(results.spyWord).toBe('BLANK (No Word)');
  });
});

describe('Daily Tasks, Activeness & Claim Idempotency', () => {
  it('evaluates task progress and milestone chests accurately', async () => {
    const loginTask = TASK_DEFINITIONS.find((t) => t.id === 'daily-login')!;
    const playTask = TASK_DEFINITIONS.find((t) => t.id === 'daily-play-1')!;
    const winTask = TASK_DEFINITIONS.find((t) => t.id === 'daily-win-1')!;
    const counters = { roundsPlayed: 1, wins: 0, wordsSubmitted: 0, friendsAction: 0, level: 1 };

    expect(getTaskCurrentProgress(loginTask, counters)).toBe(1);
    expect(getTaskCurrentProgress(playTask, counters)).toBe(1);
    expect(getTaskCurrentProgress(winTask, counters)).toBe(0);
    expect(MILESTONE_CHESTS.map((m) => m.threshold)).toEqual([10, 40, 70, 100]);

    // Task claim idempotency enforced via CoinEconomyService
    const economy = new MockCoinEconomyService(100);
    const first = await economy.creditMatchReward('task:daily-play-1:2026-12-25', 5, 'Task');
    const replay = await economy.creditMatchReward('task:daily-play-1:2026-12-25', 5, 'Task');
    expect(first.ok).toBe(true);
    expect(replay.ok).toBe(false);
    expect(replay.errorCode).toBe('DUPLICATE_REQUEST');
    expect(economy.getWallet().balance).toBe(105);
  });
});

describe('Submit Words Validation (2–30 chars)', () => {
  it('supports multi-word entries like "Burj Khalifa" and rejects invalid/unsafe entries', () => {
    expect(validateWordPairSubmission(null, 'Pen', 'Pencil').ok).toBe(false);
    expect(validateWordPairSubmission('life', '  ', 'Pencil').ok).toBe(false);
    expect(validateWordPairSubmission('life', 'A', 'Pencil').ok).toBe(false); // < 2 chars
    expect(validateWordPairSubmission('life', 'Pen', 'pen').ok).toBe(false); // identical
    expect(
      validateWordPairSubmission('life', 'X'.repeat(31), 'Short').ok,
    ).toBe(false); // > 30 chars
    expect(validateWordPairSubmission('life', '<script>', 'Pencil').ok).toBe(false);

    const validMulti = validateWordPairSubmission('nature', '  Burj Khalifa  ', ' Eiffel Tower ');
    expect(validMulti.ok).toBe(true);
    expect(validMulti.villagerWord).toBe('Burj Khalifa');
    expect(validMulti.spyWord).toBe('Eiffel Tower');
  });
});
