import fs from 'node:fs';
import path from 'node:path';
import {
  canRestoreClearedCanvas,
  interpolateStrokePoints,
  shouldFlushStrokeBatch,
  simplifyStrokePoints,
} from '@/domain/guessDrawingCanvasMath';
import { stopAllGameAudio } from '@/services/audio/stopAllGameAudio';
import {
  GD_CONSTANTS,
  GD_DRAWER_BONUS_PER_GUESS,
  GD_FEEDBACK_REASONS,
  GD_PALETTE_COLORS,
  GD_THICKNESS_OPTIONS,
  GD_TOOL_OPTIONS,
  advanceAfterRoundEnd,
  applyProgressiveHints,
  beginChoosingWord,
  canStartGuessDrawingMatch,
  computeGameOverRankings,
  createGuessDrawingPlayer,
  createGuessDrawingRoom,
  evaluateGuessSubmission,
  finishRoundToSummary,
  resetGuessDrawingToLobby,
  resolveStrokeAppearance,
  selectWordAndStartDrawing,
  toggleGuessDrawingReady,
} from '@/domain/guessDrawing';
import {
  GUESS_DRAWING_WORD_BANK,
  formatWordLengthHint,
  pickWordChoices,
} from '@/domain/guessDrawingWordBank';
import {
  STALE_LOBBY_TIMEOUT_MS,
  resolveBackgroundPresenceAction,
  shouldPromptRejoinRoom,
} from '@/domain/matchPresence';
import {
  FirebaseGuessDrawingService,
  normalizeGuessDrawingRoom,
  type FirestoreDriver,
} from '@/services/firebase';
import { guessDrawingAudio } from '@/services/guessDrawing/guessDrawingAudio';
import { createServiceContainer } from '@/services/ServiceContainer';
import type { GuessDrawingRoomState, GuessDrawingWordEntry } from '@/types/guessDrawing';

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

function make3PlayerRoom(): GuessDrawingRoomState {
  const base = createGuessDrawingRoom(
    'gd-1',
    'DRAW26',
    { id: 'u1', displayName: 'Host', avatarId: 'av-sky', rank: 'Gold', level: 2 },
    1000,
  );
  return {
    ...base,
    players: [
      ...base.players,
      createGuessDrawingPlayer(
        { id: 'u2', displayName: 'Asha', avatarId: 'av-mint', rank: 'Bronze', level: 1 },
        2,
        false,
        1000,
      ),
      createGuessDrawingPlayer(
        { id: 'u3', displayName: 'Ravi', avatarId: 'av-gold', rank: 'Silver', level: 3 },
        3,
        false,
        1000,
      ),
    ],
  };
}

const SAMPLE_WORD: GuessDrawingWordEntry = {
  word: 'red light',
  category: 'Traffic',
  hint1: 'tells vehicles to stop',
  hint2: 'top bulb on a traffic signal',
};

describe('Guess My Drawing — Rules, Tools, Scoring & Hints', () => {
  it('supports 2–6 players, ready checks, word length formatting, and 4-word refresh', () => {
    expect(GD_CONSTANTS.minPlayers).toBe(2);
    expect(GD_CONSTANTS.maxPlayers).toBe(6);
    expect(formatWordLengthHint('switch')).toBe('6 letters');
    expect(formatWordLengthHint('red light')).toBe('2 words 8 letters');

    const batch1 = pickWordChoices(GUESS_DRAWING_WORD_BANK, new Set(), 4, () => 0.1);
    expect(batch1).toHaveLength(4);
    const exclude = new Set(batch1.map((w) => w.word.toLowerCase()));
    const batch2 = pickWordChoices(GUESS_DRAWING_WORD_BANK, exclude, 4, () => 0.2);
    expect(batch2).toHaveLength(4);
    expect(batch2.every((w) => !exclude.has(w.word.toLowerCase()))).toBe(true);

    let room = make3PlayerRoom();
    expect(canStartGuessDrawingMatch(room)).toBe(false);
    room = toggleGuessDrawingReady(room, 'u1');
    room = toggleGuessDrawingReady(room, 'u2');
    expect(canStartGuessDrawingMatch(room)).toBe(false);
    room = toggleGuessDrawingReady(room, 'u3');
    expect(canStartGuessDrawingMatch(room)).toBe(true);
  });

  it('resolves pen/marker/brush/highlighter/eraser appearance across thicknesses and palette', () => {
    expect(GD_PALETTE_COLORS.length).toBeGreaterThanOrEqual(8);
    expect(GD_TOOL_OPTIONS.map((t) => t.id)).toEqual([
      'pen',
      'marker',
      'brush',
      'highlighter',
      'eraser',
    ]);
    expect(GD_THICKNESS_OPTIONS.map((t) => t.id)).toEqual(['thin', 'medium', 'thick', 'bold']);

    const pen = resolveStrokeAppearance('pen', 'thin', '#EF4444');
    const hi = resolveStrokeAppearance('highlighter', 'bold', '#EAB308');
    const eraser = resolveStrokeAppearance('eraser', 'thick', '#EF4444');

    expect(pen.opacity).toBe(1);
    expect(hi.opacity).toBeLessThan(0.5);
    expect(hi.width).toBeGreaterThan(pen.width);
    expect(eraser.color).toBe('#FFFFFF');
  });

  it('enforces early-guess point scaling, drawer leak block, hints, last-player 10s rule, and podium rankings', () => {
    const choosing = beginChoosingWord(make3PlayerRoom(), 0, [SAMPLE_WORD], 1000);
    expect(choosing.phase).toBe('choosing_word');

    let drawing = selectWordAndStartDrawing(choosing, 'u1', SAMPLE_WORD, 2000);
    expect(drawing.phase).toBe('drawing');
    expect(drawing.wordLengthHint).toBe('2 words 8 letters');

    // Progressive hints at <=52s and <=28s
    drawing = applyProgressiveHints(drawing, SAMPLE_WORD, 50, 25000);
    expect(drawing.revealedHintsCount).toBe(1);
    drawing = applyProgressiveHints(drawing, SAMPLE_WORD, 25, 50000);
    expect(drawing.revealedHintsCount).toBe(2);

    // Drawer cannot leak secret word in chat
    const leak = evaluateGuessSubmission(drawing, SAMPLE_WORD.word, 'u1', 'it is red light', 51000);
    expect(leak.outcome).toBe('blocked_drawer_leak');

    // Wrong guess updates portrait badge + chat
    const wrong = evaluateGuessSubmission(drawing, SAMPLE_WORD.word, 'u2', 'apple', 52000);
    expect(wrong.outcome).toBe('wrong');
    expect(wrong.room.players.find((p) => p.id === 'u2')?.lastWrongGuess).toBe('apple');

    // First correct guess -> +8 pts, drawer +2, AND triggers last-player 10s urgency!
    const g1 = evaluateGuessSubmission(wrong.room, SAMPLE_WORD.word, 'u2', 'Red Light', 53000);
    expect(g1.outcome).toBe('correct');
    expect(g1.pointsEarned).toBe(8);
    expect(g1.triggeredLastPlayerUrgency).toBe(true);
    expect(g1.room.players.find((p) => p.id === 'u1')?.score).toBe(GD_DRAWER_BONUS_PER_GUESS);
    expect(g1.room.messages.some((m) => m.text.includes('reduced to 10s'))).toBe(true);

    // Duplicate guess blocked
    const dup = evaluateGuessSubmission(g1.room, SAMPLE_WORD.word, 'u2', 'red light', 53500);
    expect(dup.outcome).toBe('already_guessed');

    // Second (final) guesser gets +6 pts and auto-ends round to summary!
    const g2 = evaluateGuessSubmission(g1.room, SAMPLE_WORD.word, 'u3', 'redlight', 54000);
    expect(g2.outcome).toBe('correct');
    expect(g2.pointsEarned).toBe(6);
    expect(g2.room.phase).toBe('round_end');
    expect(g2.room.revealedWord).toBe('red light');
    expect(g2.room.roundSummary?.guessedCount).toBe(2);

    // Force end of final turn -> Game Over podium rankings + EXP
    const lastTurn = { ...g2.room, currentDrawerIndex: g2.room.turnOrderIds.length - 1 };
    const over = advanceAfterRoundEnd(lastTurn, 62000);
    expect(over.phase).toBe('game_over');
    const rankings = computeGameOverRankings(over);
    expect(rankings[0].playerId).toBe('u2');
    expect(rankings[0].score).toBe(8);
    expect(rankings[0].xpEarned).toBe(40);

    expect(GD_FEEDBACK_REASONS).toHaveLength(5);
    expect(resetGuessDrawingToLobby(over).phase).toBe('lobby');
    expect(finishRoundToSummary(drawing, SAMPLE_WORD.word, [], 70000).revealedWord).toBe('red light');
  });
});

describe('Guess My Drawing — Firestore Service, Presence, Rejoin & Audio Assets', () => {
  it('handles auto-kick/rejoin, ghost pruning, feedback submission, and malformed snapshot guard', async () => {
    expect(resolveBackgroundPresenceAction('guess_drawing', 'lobby')).toBe('auto_kick');
    expect(resolveBackgroundPresenceAction('guess_drawing', 'game_over')).toBe('auto_kick');
    for (const p of ['choosing_word', 'drawing', 'round_end']) {
      expect(resolveBackgroundPresenceAction('guess_drawing', p)).toBe('keep_and_rejoin');
    }

    expect(normalizeGuessDrawingRoom(null)).toBeNull();
    const norm = normalizeGuessDrawingRoom({ roomId: 'gd-x', phase: 'broken', players: 'oops' });
    expect(norm?.phase).toBe('lobby');
    expect(norm?.players).toEqual([]);

    const { firestore, store, deleted } = makeMemoryFirestore();
    const svc = new FirebaseGuessDrawingService(firestore);
    const created = await svc.matchOrCreateRoom({
      id: 'u1',
      displayName: 'Host',
      avatarId: 'av-sky',
      rank: 'Gold',
      level: 1,
    });
    const raw = store.get(`guess_drawing_rooms/${created.roomId}`) as unknown as GuessDrawingRoomState;
    store.set(`guess_drawing_rooms/${created.roomId}`, {
      ...raw,
      players: [
        { ...raw.players[0], lastSeenAt: Date.now() },
        createGuessDrawingPlayer(
          { id: 'ghost-gd', displayName: 'Ghost', avatarId: 'av-mint', rank: 'Bronze', level: 1 },
          2,
          false,
          Date.now() - (STALE_LOBBY_TIMEOUT_MS + 5_000),
        ),
      ],
    });
    await svc.sendHeartbeat(created.roomId, 'u1');
    const afterHb = await svc.fetchRoomForRejoin(created.roomId);
    expect(afterHb?.players.map((p) => p.id)).toEqual(['u1']);

    await svc.submitWordFeedback(created.roomId, 'u1', 'switch', ['Wrong Hints']);
    expect(Array.from(store.keys()).some((k) => k.includes('/feedback/'))).toBe(true);

    store.set(`guess_drawing_rooms/${created.roomId}`, { ...afterHb, phase: 'drawing' });
    expect(
      shouldPromptRejoinRoom(
        {
          game: 'guess_drawing',
          roomId: created.roomId,
          roomCode: created.roomCode,
          playerId: 'u1',
          phase: 'drawing',
          savedAt: Date.now(),
        },
        await svc.fetchRoomForRejoin(created.roomId),
      ),
    ).toBe(true);

    await svc.leaveRoom(created.roomId, 'u1');
    expect(deleted).toContain(`guess_drawing_rooms/${created.roomId}`);
  });

  it('keeps mock-mode guessDrawing null (zero bots) and verifies all 7 WAV audio cues exist', () => {
    expect(createServiceContainer({}, true).guessDrawing).toBeNull();
    const root = path.resolve(__dirname, '../..');
    for (const f of [
      'assets/audio/gd_sfx_click.wav',
      'assets/audio/gd_sfx_draw.wav',
      'assets/audio/gd_sfx_correct.wav',
      'assets/audio/gd_sfx_wrong.wav',
      'assets/audio/gd_sfx_hint.wav',
      'assets/audio/gd_sfx_round_end.wav',
      'assets/audio/gd_sfx_game_over.wav',
    ]) {
      expect(fs.existsSync(path.join(root, f))).toBe(true);
    }
    expect(() => {
      guessDrawingAudio.setEnabled(false);
      guessDrawingAudio.playSfx('correct');
      guessDrawingAudio.setEnabled(true);
      guessDrawingAudio.dispose();
    }).not.toThrow();
  });
});

describe('Guess My Drawing — Canvas Math, Batching, Clear Undo & Cross-Game Teardown', () => {
  it('simplifies micro-jitter points while keeping endpoints and enforcing max cap', () => {
    const raw = [
      { x: 0.1, y: 0.1 },
      { x: 0.102, y: 0.102 },
      { x: 0.104, y: 0.103 },
      { x: 0.35, y: 0.4 },
      { x: 0.7, y: 0.8 },
    ];
    const simplified = simplifyStrokePoints(raw, 0.01, 10);
    expect(simplified).toHaveLength(3);
    expect(simplified[0]).toEqual({ x: 0.1, y: 0.1 });
    expect(simplified[2]).toEqual({ x: 0.7, y: 0.8 });

    const dense = Array.from({ length: 120 }, (_, i) => ({ x: i / 120, y: (i % 2) * 0.4 }));
    expect(simplifyStrokePoints(dense, 0.001, 40).length).toBeLessThanOrEqual(40);
  });

  it('interpolates fast diagonal drags smoothly without gaps and caps output length', () => {
    expect(interpolateStrokePoints([{ x: 0.2, y: 0.3 }])).toEqual([{ x: 0.2, y: 0.3 }]);
    const diagonal = interpolateStrokePoints(
      [
        { x: 0.0, y: 0.0 },
        { x: 0.2, y: 0.2 },
      ],
      0.04,
      100,
    );
    expect(diagonal.length).toBeGreaterThan(4);
    expect(diagonal[0]).toEqual({ x: 0, y: 0 });
    expect(diagonal[diagonal.length - 1]).toEqual({ x: 0.2, y: 0.2 });

    const huge = interpolateStrokePoints(
      [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      0.005,
      12,
    );
    expect(huge.length).toBeLessThanOrEqual(12);
  });

  it('batches stroke flushes cleanly and validates 5s clear-undo guard', () => {
    expect(shouldFlushStrokeBatch(1000, 2000, 0)).toBe(false);
    expect(shouldFlushStrokeBatch(1000, 1120, 1, 260, 4)).toBe(false);
    expect(shouldFlushStrokeBatch(1000, 1270, 1, 260, 4)).toBe(true);
    expect(shouldFlushStrokeBatch(1000, 1050, 4, 260, 4)).toBe(true);

    const sampleStroke = {
      id: 'st-1',
      tool: 'pen' as const,
      color: '#111827',
      width: 6,
      opacity: 1,
      points: [{ x: 0.1, y: 0.1 }],
    };
    expect(canRestoreClearedCanvas(null, 5000)).toBe(false);
    expect(canRestoreClearedCanvas({ strokes: [], expiresAtMs: 9000 }, 5000)).toBe(false);
    expect(canRestoreClearedCanvas({ strokes: [sampleStroke], expiresAtMs: 9000 }, 5000)).toBe(true);
    expect(canRestoreClearedCanvas({ strokes: [sampleStroke], expiresAtMs: 9000 }, 9001)).toBe(false);
  });

  it('sends allowlisted reactions without polluting wrong-guess state and tears down all game audio safely', async () => {
    const { firestore, store } = makeMemoryFirestore();
    const svc = new FirebaseGuessDrawingService(firestore);
    const created = await svc.matchOrCreateRoom({
      id: 'u1',
      displayName: 'Host',
      avatarId: 'av-sky',
      rank: 'Gold',
      level: 1,
    });
    const beforeCount = created.messages.length;

    await svc.sendReaction(created.roomId, 'u1', '👏');
    await svc.sendReaction(created.roomId, 'u1', 'NOT_ALLOWED');

    const updated = store.get(`guess_drawing_rooms/${created.roomId}`) as unknown as GuessDrawingRoomState;
    expect(updated.messages.length).toBe(beforeCount + 1);
    expect(updated.messages[updated.messages.length - 1].text).toBe('👏');
    expect(updated.players[0].lastWrongGuess).toBeNull();

    expect(() => stopAllGameAudio()).not.toThrow();
  });

  it('keeps pushStrokes partial-merged, restores drawer secret on rejoin, guards spectate/phase races, and handles drawer exit mid-round', async () => {
    const { firestore, store } = makeMemoryFirestore();
    const svc = new FirebaseGuessDrawingService(firestore);
    const room = await svc.matchOrCreateRoom({
      id: 'u1',
      displayName: 'Host',
      avatarId: 'av-sky',
      rank: 'Gold',
      level: 1,
    });
    await svc.joinRoomByCode(room.roomCode, {
      id: 'u2',
      displayName: 'Asha',
      avatarId: 'av-mint',
      rank: 'Silver',
      level: 1,
    });
    await svc.toggleReady(room.roomId, 'u1');
    const started = await svc.toggleReady(room.roomId, 'u2');
    expect(started.phase).toBe('choosing_word');

    // Duplicate startMatch is a safe no-op once match left lobby
    const dupStart = await svc.startMatch(room.roomId);
    expect(dupStart.roundNumber).toBe(started.roundNumber);

    const drawing = await svc.selectWord(room.roomId, started.currentDrawerId!, SAMPLE_WORD);
    expect(drawing.phase).toBe('drawing');

    // Active drawer cannot switch to spectate mid-round
    const specBlocked = await svc.toggleSpectate(room.roomId, drawing.currentDrawerId!);
    expect(specBlocked.players.find((p) => p.id === drawing.currentDrawerId)?.isSpectating).toBe(false);

    // Drawer secret restores strictly for the drawer, never for guessers
    expect(await svc.fetchSecretWordForDrawer(room.roomId, drawing.currentDrawerId!)).toBe('red light');
    const guesserId = drawing.currentDrawerId === 'u1' ? 'u2' : 'u1';
    expect(await svc.fetchSecretWordForDrawer(room.roomId, guesserId)).toBeNull();

    // Concurrent message write stays intact when pushStrokes merges only strokes + updatedAt
    await svc.sendReaction(room.roomId, guesserId, '🔥');
    const rxCount = (store.get(`guess_drawing_rooms/${room.roomId}`) as unknown as GuessDrawingRoomState)
      .messages.length;
    await svc.pushStrokes(room.roomId, [
      {
        id: 'st-partial',
        tool: 'pen',
        color: '#111827',
        width: 5,
        opacity: 1,
        points: [{ x: 0.2, y: 0.2 }, { x: 0.5, y: 0.5 }],
      },
    ]);
    const afterStroke = store.get(`guess_drawing_rooms/${room.roomId}`) as unknown as GuessDrawingRoomState;
    expect(afterStroke.strokes).toHaveLength(1);
    expect(afterStroke.messages).toHaveLength(rxCount);

    // Hint text stripped cleanly from roundSummary.category
    const hinted = applyProgressiveHints(afterStroke, SAMPLE_WORD, 45, Date.now());
    expect(finishRoundToSummary(hinted, SAMPLE_WORD.word, []).roundSummary?.category).toBe('Traffic');

    // Drawer leaving with < minPlayers left ends match cleanly to game_over (never freezes)
    await svc.leaveRoom(room.roomId, drawing.currentDrawerId!);
    const afterLeave = store.get(`guess_drawing_rooms/${room.roomId}`) as unknown as GuessDrawingRoomState;
    expect(afterLeave.phase).toBe('game_over');
  });
});
