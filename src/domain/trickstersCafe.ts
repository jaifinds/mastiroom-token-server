import type {
  TrickstersCard,
  TrickstersCardKind,
  TrickstersEngineSnapshot,
  TrickstersPlayerSeat,
  TrickstersRevealResult,
  TrickstersThemeKind,
} from '@/types/tricksters';

export const TRICKSTERS_CONSTANTS = {
  maxPlayers: 4,
  minPlayersToStart: 3, // Strictly min 3, max 4 real players to start a table
  cardsPerPlayer: 5,
  totalDeckSize: 20,
  minPlayCount: 1,
  maxPlayCount: 3,
  fusesPerPlayer: 3,
  turnDurationSeconds: 28,
  goldEntryFee: 100,
  goldBasePoints: 20,
  standardEntryFee: 0,
  standardBasePoints: 0,
  deckCounts: {
    sun: 6,
    moon: 6,
    star: 6,
    magician: 2,
  } as const,
} as const;

export const TRICKSTERS_THEME_OPTIONS: readonly TrickstersThemeKind[] = ['sun', 'moon', 'star'];

export const TRICKSTERS_RULES_SLIDES = [
  {
    id: 'slide-1',
    title: 'Deck & Round Deal',
    body:
      '20 cards in total: 6 each of Sun, Moon, and Star cards, plus 2 Magician wild cards. At the start of each round, 1 card is selected from Sun/Moon/Star as the Theme card, and 5 cards are dealt to each player. Magician cards are universal and always count as the Theme card. Tap "Check" to view your cards privately.',
    highlights: ['6 Sun', '6 Moon', '6 Star', '2 Magician (Wild)'],
  },
  {
    id: 'slide-2',
    title: 'Play 1–3 Cards or Question',
    body:
      'Players take turns playing 1–3 cards face-down, always claiming they match the Theme card shown in the top corner. Instead of playing, you can tap "Question" to challenge the previous player — you lied! When only one player has cards left, they automatically question the previous player.',
    highlights: ['Play 1–3 Cards', 'Claim Theme Card', 'Auto-Question Last Player'],
  },
  {
    id: 'slide-3',
    title: 'Reveal & Penalty Check',
    body:
      'When someone questions, the previous player’s cards flip over. If ALL flipped cards are the Theme card or Magician (shown in green), the questioning fails and the questioner takes the penalty. If ANY card does not match (shown in red), the questioning succeeds and the previous player takes the penalty.',
    highlights: ['Green = Match / Wild', 'Red = Bluff / Caught', 'Penalty Then Re-Deal'],
  },
  {
    id: 'slide-4',
    title: '3-Fuse Bomb Penalty (3/3)',
    body:
      'The penalized player cuts one fuse on the bomb in front of them. Only 1 of the 3 fuses is real and will explode when cut — nobody knows which fuse is live. Track cut fuses in the upper corner (3/3). After a bomb explodes, that player is out. Last player left at the table wins!',
    highlights: ['3 Fuses (3/3)', '1 Live Wire', 'Last Standing Wins'],
  },
] as const;

export const TRICKSTERS_GIFTS = [
  { id: 'egg' as const, label: 'Egg', icon: 'egg-outline' as const, costCoins: 1, accent: '#FEF3C7' },
  { id: 'flower' as const, label: 'Rose', icon: 'flower-outline' as const, costCoins: 1, accent: '#FDA4AF' },
  { id: 'bomb_toast' as const, label: 'Boom', icon: 'flame-outline' as const, costCoins: 100, accent: '#FDE047' },
] as const;

export const TRICKSTERS_HATS = [
  { id: 'fedora', label: 'Velvet Fedora', icon: 'ribbon-outline', accent: '#F59E0B', cost: 0 },
  { id: 'tophat', label: 'Amber Top Hat', icon: 'prism-outline', accent: '#FBBF24', cost: 0 },
  { id: 'visor', label: 'Cyan Visor', icon: 'glasses-outline', accent: '#38BDF8', cost: 0 },
  { id: 'crown', label: 'Starlight Crown', icon: 'star-outline', accent: '#FDE047', cost: 0 },
] as const;

export const TRICKSTERS_QUESTION_EFFECTS = [
  { id: 'stamp', label: 'Classic Stamp', icon: 'alert-circle-outline', accent: '#EF4444' },
  { id: 'shockwave', label: 'Amber Shockwave', icon: 'radio-outline', accent: '#F59E0B' },
  { id: 'shatter', label: 'Ice Shatter', icon: 'snow-outline', accent: '#38BDF8' },
] as const;

export const TRICKSTERS_LEADING_EFFECTS = [
  { id: 'spotlight', label: 'Warm Spotlight', icon: 'sunny-outline', accent: '#FDE047' },
  { id: 'royal_glow', label: 'Royal Glow', icon: 'sparkles-outline', accent: '#A855F7' },
  { id: 'emerald_pulse', label: 'Emerald Pulse', icon: 'pulse-outline', accent: '#10B981' },
] as const;

/** Builds the exact 20-card Tricksters Cafe deck (6 Sun, 6 Moon, 6 Star, 2 Magician). */
export function buildTrickstersDeck(): TrickstersCard[] {
  const deck: TrickstersCard[] = [];
  const entries: Array<[TrickstersCardKind, number]> = [
    ['sun', TRICKSTERS_CONSTANTS.deckCounts.sun],
    ['moon', TRICKSTERS_CONSTANTS.deckCounts.moon],
    ['star', TRICKSTERS_CONSTANTS.deckCounts.star],
    ['magician', TRICKSTERS_CONSTANTS.deckCounts.magician],
  ];
  for (const [kind, count] of entries) {
    for (let i = 1; i <= count; i += 1) {
      deck.push({ id: `${kind}-${i}`, kind });
    }
  }
  return deck;
}

export function shuffleCards<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickRoundTheme(rng: () => number = Math.random): TrickstersThemeKind {
  const idx = Math.floor(rng() * TRICKSTERS_THEME_OPTIONS.length) % TRICKSTERS_THEME_OPTIONS.length;
  return TRICKSTERS_THEME_OPTIONS[idx];
}

/** Magician is a wild card and always counts as matching the round's Theme card. */
export function isCardMatchingTheme(card: TrickstersCard, theme: TrickstersThemeKind): boolean {
  return card.kind === theme || card.kind === 'magician';
}

export function getActiveSeats(players: readonly TrickstersPlayerSeat[]): TrickstersPlayerSeat[] {
  return players.filter((p) => !p.isEliminated);
}

/** Returns true when only 1 active player still holds cards (must automatically question previous player). */
export function shouldAutoQuestion(
  players: readonly TrickstersPlayerSeat[],
  handsByPlayerId: Record<string, TrickstersCard[]>,
): boolean {
  const activeWithCards = getActiveSeats(players).filter(
    (p) => (handsByPlayerId[p.id]?.length ?? 0) > 0,
  );
  return activeWithCards.length === 1;
}

export function assignRealFuses(
  players: readonly TrickstersPlayerSeat[],
  existing: Record<string, number> = {},
  cutWiresByPlayerId: Record<string, number[]> = {},
  rng: () => number = Math.random,
): Record<string, number> {
  const next: Record<string, number> = { ...existing };
  for (const p of players) {
    const cut = cutWiresByPlayerId[p.id] ?? [];
    const current = next[p.id];
    const validCurrent =
      typeof current === 'number' &&
      current >= 0 &&
      current < TRICKSTERS_CONSTANTS.fusesPerPlayer &&
      !cut.includes(current);
    if (!validCurrent) {
      const remaining = [0, 1, 2].filter((idx) => !cut.includes(idx));
      if (remaining.length > 0) {
        next[p.id] = remaining[Math.floor(rng() * remaining.length) % remaining.length];
      }
    }
  }
  return next;
}

/**
 * Deals a fresh Tricksters Cafe round:
 * - Selects Theme card (`sun` | `moon` | `star`).
 * - Shuffles exact 20-card deck and deals 5 cards to each alive seat (up to 4 seats).
 * - Preserves each player's cut fuses and hidden live fuse index across rounds.
 */
export function dealTrickstersRound(
  snapshot: TrickstersEngineSnapshot,
  rng: () => number = Math.random,
  nowMs: number = Date.now(),
): TrickstersEngineSnapshot {
  const alive = getActiveSeats(snapshot.room.players);
  if (alive.length < 2) {
    const winner = alive[0]?.id ?? null;
    return {
      ...snapshot,
      room: {
        ...snapshot.room,
        phase: 'GAME_OVER',
        winnerPlayerId: winner,
        activeTurnPlayerId: null,
        turnDeadlineMs: null,
        updatedAt: nowMs,
      },
    };
  }

  const deck = shuffleCards(buildTrickstersDeck(), rng);
  const themeCard = pickRoundTheme(rng);
  const handsByPlayerId: Record<string, TrickstersCard[]> = {};
  let cursor = 0;

  for (const p of snapshot.room.players) {
    if (p.isEliminated) {
      handsByPlayerId[p.id] = [];
      continue;
    }
    handsByPlayerId[p.id] = deck.slice(cursor, cursor + TRICKSTERS_CONSTANTS.cardsPerPlayer);
    cursor += TRICKSTERS_CONSTANTS.cardsPerPlayer;
  }

  const firstSeat = alive[Math.floor(rng() * alive.length)];
  const realFuseByPlayerId = assignRealFuses(
    alive,
    snapshot.realFuseByPlayerId,
    snapshot.room.cutWiresByPlayerId ?? {},
    rng,
  );

  return {
    room: {
      ...snapshot.room,
      phase: 'TURN_ACTIVE',
      roundNumber: snapshot.room.roundNumber + 1,
      themeCard,
      activeTurnPlayerId: firstSeat.id,
      turnDeadlineMs: nowMs + TRICKSTERS_CONSTANTS.turnDurationSeconds * 1000,
      lastPlay: null,
      revealResult: null,
      fuseState: null,
      winnerPlayerId: null,
      players: snapshot.room.players.map((p) => ({
        ...p,
        handCount: handsByPlayerId[p.id]?.length ?? 0,
      })),
      updatedAt: nowMs,
    },
    handsByPlayerId,
    playedCardsById: {},
    realFuseByPlayerId,
  };
}

function findNextTurnPlayerId(
  players: readonly TrickstersPlayerSeat[],
  handsByPlayerId: Record<string, TrickstersCard[]>,
  currentPlayerId: string,
): string | null {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const startIdx = ordered.findIndex((p) => p.id === currentPlayerId);
  if (startIdx < 0) return null;

  for (let offset = 1; offset <= ordered.length; offset += 1) {
    const candidate = ordered[(startIdx + offset) % ordered.length];
    if (!candidate.isEliminated && (handsByPlayerId[candidate.id]?.length ?? 0) > 0) {
      return candidate.id;
    }
  }
  return null;
}

/**
 * Plays 1–3 cards claiming the round's Theme card.
 * If after playing only 1 active player still holds cards, automatically triggers Question!
 */
export function playTrickstersCards(
  snapshot: TrickstersEngineSnapshot,
  playerId: string,
  cardIds: string[],
  nowMs: number = Date.now(),
): TrickstersEngineSnapshot {
  const { room } = snapshot;
  if (room.phase !== 'TURN_ACTIVE') {
    throw new Error('Cannot play cards outside an active turn.');
  }
  if (room.activeTurnPlayerId !== playerId) {
    throw new Error('It is not your turn to play.');
  }
  if (!room.themeCard) {
    throw new Error('Round theme card is missing.');
  }
  const uniqueIds = Array.from(new Set(cardIds));
  if (
    uniqueIds.length < TRICKSTERS_CONSTANTS.minPlayCount ||
    uniqueIds.length > TRICKSTERS_CONSTANTS.maxPlayCount
  ) {
    throw new Error('Play between 1 and 3 cards.');
  }

  const currentHand = snapshot.handsByPlayerId[playerId] ?? [];
  const selectedCards: TrickstersCard[] = [];
  for (const id of uniqueIds) {
    const card = currentHand.find((c) => c.id === id);
    if (!card) {
      throw new Error('Selected card is not in your hand.');
    }
    selectedCards.push(card);
  }

  const remainingHand = currentHand.filter((c) => !uniqueIds.includes(c.id));
  const nextHands: Record<string, TrickstersCard[]> = {
    ...snapshot.handsByPlayerId,
    [playerId]: remainingHand,
  };
  const nextPlayedMap: Record<string, TrickstersCard> = { ...snapshot.playedCardsById };
  for (const c of selectedCards) {
    nextPlayedMap[c.id] = c;
  }

  const player = room.players.find((p) => p.id === playerId)!;
  const nextTurnId = findNextTurnPlayerId(room.players, nextHands, playerId);

  const updatedSnapshot: TrickstersEngineSnapshot = {
    ...snapshot,
    handsByPlayerId: nextHands,
    playedCardsById: nextPlayedMap,
    room: {
      ...room,
      players: room.players.map((p) => ({
        ...p,
        handCount: nextHands[p.id]?.length ?? 0,
      })),
      lastPlay: {
        playerId,
        playerName: player.displayName,
        cardIds: uniqueIds,
        claimedTheme: room.themeCard,
        count: uniqueIds.length,
        playedAt: nowMs,
      },
      activeTurnPlayerId: nextTurnId,
      turnDeadlineMs: nowMs + TRICKSTERS_CONSTANTS.turnDurationSeconds * 1000,
      updatedAt: nowMs,
    },
  };

  // Rules Slide 2: When only 1 player has cards left, they automatically question the previous player!
  if (nextTurnId && nextTurnId !== playerId && shouldAutoQuestion(updatedSnapshot.room.players, nextHands)) {
    return resolveTrickstersQuestion(updatedSnapshot, nextTurnId, true, nowMs);
  }

  return updatedSnapshot;
}

/**
 * Resolves a "Question" (challenge) against the previous player's played cards.
 * - ALL cards match Theme or Magician (green) => Question fails => Questioner gets penalty.
 * - ANY card differs from Theme and is not Magician (red) => Question succeeds => Previous player gets penalty.
 */
export function resolveTrickstersQuestion(
  snapshot: TrickstersEngineSnapshot,
  questionerId: string,
  wasAutoQuestion = false,
  nowMs: number = Date.now(),
): TrickstersEngineSnapshot {
  const { room } = snapshot;
  if (room.phase !== 'TURN_ACTIVE') {
    throw new Error('Cannot question right now.');
  }
  if (!room.lastPlay || !room.themeCard) {
    throw new Error('No previous play to question.');
  }
  if (!wasAutoQuestion && room.activeTurnPlayerId !== questionerId) {
    throw new Error('Only the active turn player can question.');
  }
  if (room.lastPlay.playerId === questionerId) {
    throw new Error('You cannot question your own play.');
  }

  const questioner = room.players.find((p) => p.id === questionerId);
  const questioned = room.players.find((p) => p.id === room.lastPlay!.playerId);
  if (!questioner || !questioned) {
    throw new Error('Player not found at table.');
  }

  const revealedCards = room.lastPlay.cardIds.map((id) => {
    const card = snapshot.playedCardsById[id];
    if (!card) {
      throw new Error(`Missing played card record: ${id}`);
    }
    return {
      id: card.id,
      kind: card.kind,
      matchesTheme: isCardMatchingTheme(card, room.themeCard!),
    };
  });

  const allMatched = revealedCards.every((c) => c.matchesTheme);
  const questionSucceeded = !allMatched;
  const penalized = questionSucceeded ? questioned : questioner;

  const revealResult: TrickstersRevealResult = {
    questionerId: questioner.id,
    questionerName: questioner.displayName,
    questionedId: questioned.id,
    questionedName: questioned.displayName,
    questionSucceeded,
    penalizedPlayerId: penalized.id,
    penalizedPlayerName: penalized.displayName,
    wasAutoQuestion,
    revealedCards,
  };

  return {
    ...snapshot,
    room: {
      ...room,
      phase: 'REVEAL',
      activeTurnPlayerId: penalized.id,
      turnDeadlineMs: null,
      revealResult,
      fuseState: {
        targetPlayerId: penalized.id,
        targetPlayerName: penalized.displayName,
        cutWireIndices: [],
        exploded: false,
        lastCutIndex: null,
      },
      updatedAt: nowMs,
    },
  };
}

/** Transitions from REVEAL into the 3-fuse wire-cut penalty step. */
export function advanceToFusePenalty(
  snapshot: TrickstersEngineSnapshot,
  nowMs: number = Date.now(),
): TrickstersEngineSnapshot {
  if (snapshot.room.phase !== 'REVEAL' || !snapshot.room.revealResult) {
    throw new Error('Must be in REVEAL phase before cutting a fuse.');
  }
  const targetId = snapshot.room.revealResult.penalizedPlayerId;
  const target = snapshot.room.players.find((p) => p.id === targetId);
  if (!target) {
    throw new Error('Penalized player not found.');
  }

  const existingCuts = snapshot.room.cutWiresByPlayerId?.[targetId] ?? [];
  return {
    ...snapshot,
    room: {
      ...snapshot.room,
      phase: 'PENALTY_FUSE',
      activeTurnPlayerId: targetId,
      fuseState: {
        targetPlayerId: targetId,
        targetPlayerName: target.displayName,
        cutWireIndices: [...existingCuts],
        exploded: false,
        lastCutIndex: null,
      },
      updatedAt: nowMs,
    },
  };
}

/**
 * Rules Slide 4 (3-fuse `3/3` rule + post-02:31 wire-cutting flow):
 * - Player cuts one uncut fuse index (`0` = red, `1` = blue, `2` = yellow).
 * - Rejects cutting an already-cut wire so `3/3 -> 2/3 -> 1/3` stays accurate across rounds.
 * - If it matches the player's hidden real fuse, the bomb explodes and eliminates them
 *   (entering spectator state). If 1 player remains, they win (`GAME_OVER`).
 * - Otherwise, the fuse is marked cut (`fusesCut += 1`), the round ends, and the next
 *   round re-deals cleanly with previously cut fuses preserved.
 */
export function cutTrickstersFuse(
  snapshot: TrickstersEngineSnapshot,
  playerId: string,
  wireIndex: number,
  nowMs: number = Date.now(),
): TrickstersEngineSnapshot {
  const { room } = snapshot;
  if (room.phase !== 'PENALTY_FUSE' || !room.fuseState) {
    throw new Error('No fuse penalty is currently active.');
  }
  if (room.fuseState.targetPlayerId !== playerId) {
    throw new Error('Only the penalized player may cut a fuse.');
  }
  if (!Number.isInteger(wireIndex) || wireIndex < 0 || wireIndex >= TRICKSTERS_CONSTANTS.fusesPerPlayer) {
    throw new Error('Fuse wire index must be 0, 1, or 2.');
  }

  const prevCutWires = room.cutWiresByPlayerId?.[playerId] ?? room.fuseState.cutWireIndices ?? [];
  if (prevCutWires.includes(wireIndex)) {
    throw new Error('That wire has already been cut.');
  }

  const realFuse = snapshot.realFuseByPlayerId[playerId] ?? 0;
  const exploded = wireIndex === realFuse;
  const nextCutWires = Array.from(new Set([...prevCutWires, wireIndex]));

  const updatedPlayers = room.players.map((p) => {
    if (p.id !== playerId) return p;
    const nextCut = Math.min(TRICKSTERS_CONSTANTS.fusesPerPlayer, nextCutWires.length);
    const out = exploded || nextCut >= TRICKSTERS_CONSTANTS.fusesPerPlayer;
    return {
      ...p,
      fusesCut: exploded ? TRICKSTERS_CONSTANTS.fusesPerPlayer : nextCut,
      isEliminated: out,
      isSpectating: out,
    };
  });

  const alive = getActiveSeats(updatedPlayers);
  const gameOver = alive.length <= 1;

  return {
    ...snapshot,
    room: {
      ...room,
      phase: gameOver ? 'GAME_OVER' : 'ROUND_END',
      players: updatedPlayers,
      cutWiresByPlayerId: {
        ...(room.cutWiresByPlayerId ?? {}),
        [playerId]: nextCutWires,
      },
      winnerPlayerId: gameOver ? (alive[0]?.id ?? null) : null,
      fuseState: {
        ...room.fuseState,
        cutWireIndices: nextCutWires,
        exploded,
        lastCutIndex: wireIndex,
      },
      updatedAt: nowMs,
    },
  };
}

/**
 * Cleanly resets every seated player's fuses, elimination/spectator flags, and hands
 * for a "Match again" rematch at the same table.
 */
export function resetTrickstersMatch(
  snapshot: TrickstersEngineSnapshot,
  rng: () => number = Math.random,
  nowMs: number = Date.now(),
): TrickstersEngineSnapshot {
  const resetPlayers = snapshot.room.players.map((p) => ({
    ...p,
    fusesCut: 0,
    isEliminated: false,
    isSpectating: false,
    handCount: 0,
  }));
  const freshBase: TrickstersEngineSnapshot = {
    room: {
      ...snapshot.room,
      phase: 'MATCHMAKING',
      roundNumber: 0,
      themeCard: null,
      players: resetPlayers,
      activeTurnPlayerId: null,
      turnDeadlineMs: null,
      lastPlay: null,
      revealResult: null,
      fuseState: null,
      cutWiresByPlayerId: {},
      winnerPlayerId: null,
      updatedAt: nowMs,
    },
    handsByPlayerId: {},
    playedCardsById: {},
    realFuseByPlayerId: {},
  };
  if (resetPlayers.length >= TRICKSTERS_CONSTANTS.minPlayersToStart) {
    return dealTrickstersRound(freshBase, rng, nowMs);
  }
  return freshBase;
}

export function getTrickstersSfxCue(
  event: 'safe_cut' | 'explosion' | 'reveal_ok' | 'reveal_bluff' | 'card_play',
  sfxVolume: number,
): { shouldPlay: boolean; event: string; gain: number } {
  const clamped = Math.max(0, Math.min(100, sfxVolume));
  return {
    shouldPlay: clamped > 0,
    event,
    gain: Number((clamped / 100).toFixed(2)),
  };
}
