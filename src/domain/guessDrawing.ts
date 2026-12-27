import { formatWordLengthHint, pickWordChoices } from './guessDrawingWordBank';
import type { PublicCosmeticShowcase } from './publicCosmetics';
import type { RankTier } from '@/types';
import type {
  DrawingStroke,
  DrawingThicknessKind,
  DrawingToolKind,
  GuessDrawingFeedbackReason,
  GuessDrawingPlayerState,
  GuessDrawingRankingRow,
  GuessDrawingRoomState,
  GuessDrawingWordEntry,
} from '@/types/guessDrawing';

export const GD_CONSTANTS = {
  minPlayers: 2,
  maxPlayers: 6,
  choosingDurationSec: 15,
  drawingDurationSec: 75,
  lastPlayerUrgencySec: 10,
  roundEndDurationSec: 7,
  hint1ThresholdSec: 52,
  hint2ThresholdSec: 28,
  giftSmallCoins: 5,
  giftLargeCoins: 10,
  canvasMaxStrokes: 65,
  canvasMaxPointsPerStroke: 90,
} as const;

export const GD_PALETTE_COLORS = [
  '#111827',
  '#EF4444',
  '#F97316',
  '#EAB308',
  '#22C55E',
  '#06B6D4',
  '#2563EB',
  '#9333EA',
  '#EC4899',
  '#78350F',
] as const;

export const GD_TOOL_OPTIONS: ReadonlyArray<{
  id: DrawingToolKind;
  label: string;
  opacity: number;
  widthScale: number;
}> = [
  { id: 'pen', label: 'Pen', opacity: 1, widthScale: 1.0 },
  { id: 'marker', label: 'Marker', opacity: 0.92, widthScale: 1.55 },
  { id: 'brush', label: 'Brush', opacity: 0.8, widthScale: 2.1 },
  { id: 'highlighter', label: 'Highlighter', opacity: 0.36, widthScale: 2.8 },
  { id: 'eraser', label: 'Eraser', opacity: 1, widthScale: 2.6 },
] as const;

export const GD_THICKNESS_OPTIONS: ReadonlyArray<{
  id: DrawingThicknessKind;
  label: string;
  baseWidth: number;
}> = [
  { id: 'thin', label: 'S', baseWidth: 3 },
  { id: 'medium', label: 'M', baseWidth: 6 },
  { id: 'thick', label: 'L', baseWidth: 10 },
  { id: 'bold', label: 'XL', baseWidth: 15 },
] as const;

export const GD_FEEDBACK_REASONS: readonly GuessDrawingFeedbackReason[] = [
  'Wrong Classification',
  'Wrong Hints',
  'Do not Understand This Word',
  'Too Complicated to Draw',
  'Multiple Meanings for a Word',
] as const;

export const GD_SCORE_SCHEDULE = [8, 6, 4, 3, 2] as const;
export const GD_DRAWER_BONUS_PER_GUESS = 2;

export interface GuessDrawingJoinProfile {
  id: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  rank: RankTier;
  level: number;
  equippedCosmetics?: PublicCosmeticShowcase;
}

export function resolveStrokeAppearance(
  tool: DrawingToolKind,
  thickness: DrawingThicknessKind,
  color: string,
): { color: string; width: number; opacity: number } {
  const toolSpec = GD_TOOL_OPTIONS.find((t) => t.id === tool) ?? GD_TOOL_OPTIONS[0];
  const thickSpec =
    GD_THICKNESS_OPTIONS.find((k) => k.id === thickness) ?? GD_THICKNESS_OPTIONS[1];
  return {
    color: tool === 'eraser' ? '#FFFFFF' : color,
    width: Math.round(thickSpec.baseWidth * toolSpec.widthScale * 10) / 10,
    opacity: toolSpec.opacity,
  };
}

export function normalizeGuessToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function createGuessDrawingPlayer(
  profile: GuessDrawingJoinProfile,
  seatNumber: number,
  isOwner: boolean,
  nowMs: number = Date.now(),
): GuessDrawingPlayerState {
  return {
    id: profile.id,
    displayName: profile.displayName,
    avatarId: profile.avatarId,
    dpUri: profile.dpUri ?? null,
    rank: profile.rank,
    level: profile.level,
    ...(profile.equippedCosmetics ? { equippedCosmetics: profile.equippedCosmetics } : {}),
    seatNumber,
    isOwner,
    isReady: false,
    isSpectating: false,
    score: 0,
    roundPoints: 0,
    guessedCorrectly: false,
    lastWrongGuess: null,
    lastSeenAt: nowMs,
  };
}

export function createGuessDrawingRoom(
  roomId: string,
  roomCode: string,
  host: GuessDrawingJoinProfile,
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  return {
    roomId,
    roomCode,
    ownerPlayerId: host.id,
    phase: 'lobby',
    phaseDeadlineMs: null,
    roundNumber: 0,
    turnOrderIds: [],
    currentDrawerIndex: 0,
    currentDrawerId: null,
    wordLengthHint: null,
    categoryHint: null,
    revealedHintsCount: 0,
    wordChoices: [],
    revealedWord: null,
    strokes: [],
    players: [createGuessDrawingPlayer(host, 1, true, nowMs)],
    messages: [
      {
        id: `sys-${nowMs}-join`,
        kind: 'system',
        text: `${host.displayName} entered the room`,
        timestamp: nowMs,
      },
    ],
    roundSummary: null,
    minPlayers: GD_CONSTANTS.minPlayers,
    maxPlayers: GD_CONSTANTS.maxPlayers,
    updatedAt: nowMs,
  };
}

export function toggleGuessDrawingReady(
  room: GuessDrawingRoomState,
  playerId: string,
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  if (room.phase !== 'lobby') return room;
  const players = room.players.map((p) =>
    p.id === playerId ? { ...p, isReady: !p.isReady } : p,
  );
  return { ...room, players, updatedAt: nowMs };
}

export function canStartGuessDrawingMatch(room: GuessDrawingRoomState): boolean {
  const active = room.players.filter((p) => !p.isSpectating);
  return active.length >= room.minPlayers && active.every((p) => p.isReady);
}

export function beginChoosingWord(
  room: GuessDrawingRoomState,
  drawerIndex: number,
  choices: GuessDrawingWordEntry[] = pickWordChoices(),
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  const turnOrder =
    room.turnOrderIds.length > 0
      ? room.turnOrderIds
      : room.players.filter((p) => !p.isSpectating).map((p) => p.id);
  if (turnOrder.length < room.minPlayers) {
    throw new Error(`Need at least ${room.minPlayers} active players to start Guess My Drawing.`);
  }
  const safeIdx = Math.max(0, Math.min(turnOrder.length - 1, drawerIndex));
  const drawerId = turnOrder[safeIdx];
  const drawer = room.players.find((p) => p.id === drawerId);

  const isFirstTurn = room.roundNumber === 0 && safeIdx === 0;
  const addedMsgs = [
    ...(isFirstTurn
      ? [
          {
            id: `sys-${nowMs}-start`,
            kind: 'system' as const,
            text: `Game start! ${drawer?.displayName ?? 'Player'} will start drawing`,
            timestamp: nowMs,
          },
        ]
      : []),
    {
      id: `sys-${nowMs}-choose`,
      kind: 'system' as const,
      text: `Please wait. ${drawer?.displayName ?? 'Player'} is selecting the word...`,
      timestamp: nowMs + 1,
    },
  ];

  return {
    ...room,
    phase: 'choosing_word',
    phaseDeadlineMs: nowMs + GD_CONSTANTS.choosingDurationSec * 1000,
    roundNumber: room.roundNumber + 1,
    turnOrderIds: turnOrder,
    currentDrawerIndex: safeIdx,
    currentDrawerId: drawerId,
    wordLengthHint: null,
    categoryHint: null,
    revealedHintsCount: 0,
    wordChoices: choices,
    revealedWord: null,
    strokes: [],
    roundSummary: null,
    players: room.players.map((p) => ({
      ...p,
      roundPoints: 0,
      guessedCorrectly: false,
      lastWrongGuess: null,
    })),
    messages: [...room.messages.slice(-45), ...addedMsgs],
    updatedAt: nowMs,
  };
}

export function selectWordAndStartDrawing(
  room: GuessDrawingRoomState,
  drawerId: string,
  entry: GuessDrawingWordEntry,
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  if (room.phase !== 'choosing_word' || room.currentDrawerId !== drawerId) {
    return room;
  }
  const drawer = room.players.find((p) => p.id === drawerId);
  return {
    ...room,
    phase: 'drawing',
    phaseDeadlineMs: nowMs + GD_CONSTANTS.drawingDurationSec * 1000,
    wordLengthHint: formatWordLengthHint(entry.word),
    categoryHint: entry.category,
    revealedHintsCount: 0,
    wordChoices: [],
    revealedWord: null,
    strokes: [],
    messages: [
      ...room.messages.slice(-46),
      {
        id: `sys-${nowMs}-draw`,
        kind: 'system',
        text: `${drawer?.displayName ?? 'Player'} begin to draw`,
        timestamp: nowMs,
      },
    ],
    updatedAt: nowMs,
  };
}

export function evaluateGuessSubmission(
  room: GuessDrawingRoomState,
  secretWord: string,
  playerId: string,
  rawText: string,
  nowMs: number = Date.now(),
): {
  outcome: 'blocked_drawer_leak' | 'already_guessed' | 'correct' | 'wrong' | 'ignored';
  room: GuessDrawingRoomState;
  pointsEarned: number;
  triggeredLastPlayerUrgency: boolean;
} {
  const cleanText = rawText.trim().slice(0, 60);
  if (!cleanText || room.phase !== 'drawing') {
    return { outcome: 'ignored', room, pointsEarned: 0, triggeredLastPlayerUrgency: false };
  }
  const actor = room.players.find((p) => p.id === playerId);
  if (!actor || actor.isSpectating) {
    return { outcome: 'ignored', room, pointsEarned: 0, triggeredLastPlayerUrgency: false };
  }

  const guessNorm = normalizeGuessToken(cleanText);
  const secretNorm = normalizeGuessToken(secretWord);

  // Active drawer cannot leak the secret word in chat
  if (room.currentDrawerId === playerId) {
    if (secretNorm.length > 0 && guessNorm.includes(secretNorm)) {
      return {
        outcome: 'blocked_drawer_leak',
        room,
        pointsEarned: 0,
        triggeredLastPlayerUrgency: false,
      };
    }
    return { outcome: 'ignored', room, pointsEarned: 0, triggeredLastPlayerUrgency: false };
  }

  if (actor.guessedCorrectly) {
    return { outcome: 'already_guessed', room, pointsEarned: 0, triggeredLastPlayerUrgency: false };
  }

  const alreadyRightCount = room.players.filter(
    (p) => p.id !== room.currentDrawerId && !p.isSpectating && p.guessedCorrectly,
  ).length;
  const totalGuessers = room.players.filter(
    (p) => p.id !== room.currentDrawerId && !p.isSpectating,
  ).length;

  if (secretNorm.length > 0 && guessNorm === secretNorm) {
    const pts = GD_SCORE_SCHEDULE[Math.min(alreadyRightCount, GD_SCORE_SCHEDULE.length - 1)];
    const players = room.players.map((p) => {
      if (p.id === playerId) {
        return {
          ...p,
          guessedCorrectly: true,
          score: p.score + pts,
          roundPoints: p.roundPoints + pts,
          lastWrongGuess: null,
        };
      }
      if (p.id === room.currentDrawerId) {
        return {
          ...p,
          score: p.score + GD_DRAWER_BONUS_PER_GUESS,
          roundPoints: p.roundPoints + GD_DRAWER_BONUS_PER_GUESS,
        };
      }
      return p;
    });

    const newRightCount = alreadyRightCount + 1;
    const unguessedLeft = Math.max(0, totalGuessers - newRightCount);
    const messages = [
      ...room.messages.slice(-45),
      {
        id: `ok-${nowMs}-${playerId}`,
        kind: 'correct' as const,
        senderId: playerId,
        senderName: actor.displayName,
        text: `${actor.displayName} got it and won ${pts} points`,
        timestamp: nowMs,
      },
    ];

    let nextDeadline = room.phaseDeadlineMs;
    let triggeredLastPlayerUrgency = false;

    // Exact rule from video: when only 1 player remains unguessed, cut timer to 10s!
    if (unguessedLeft === 1 && totalGuessers >= 2) {
      const cap = nowMs + GD_CONSTANTS.lastPlayerUrgencySec * 1000;
      if (!nextDeadline || nextDeadline > cap) {
        nextDeadline = cap;
        triggeredLastPlayerUrgency = true;
        messages.push({
          id: `sys-${nowMs}-urgency`,
          kind: 'system',
          text: "Only 1 player left! The time is reduced to 10s. C'mon!",
          timestamp: nowMs + 1,
        });
      }
    }

    const updated: GuessDrawingRoomState = {
      ...room,
      players,
      messages,
      phaseDeadlineMs: nextDeadline,
      updatedAt: nowMs,
    };

    if (unguessedLeft === 0) {
      return {
        outcome: 'correct',
        room: finishRoundToSummary(updated, secretWord, updated.strokes, nowMs),
        pointsEarned: pts,
        triggeredLastPlayerUrgency: false,
      };
    }

    return { outcome: 'correct', room: updated, pointsEarned: pts, triggeredLastPlayerUrgency };
  }

  // Wrong guess: reflect in chat & attach compact `X <guess>` badge onto player portrait!
  return {
    outcome: 'wrong',
    room: {
      ...room,
      players: room.players.map((p) =>
        p.id === playerId ? { ...p, lastWrongGuess: cleanText.slice(0, 14) } : p,
      ),
      messages: [
        ...room.messages.slice(-46),
        {
          id: `g-${nowMs}-${playerId}`,
          kind: 'guess',
          senderId: playerId,
          senderName: actor.displayName,
          text: cleanText,
          timestamp: nowMs,
        },
      ],
      updatedAt: nowMs,
    },
    pointsEarned: 0,
    triggeredLastPlayerUrgency: false,
  };
}

export function applyProgressiveHints(
  room: GuessDrawingRoomState,
  entry: GuessDrawingWordEntry,
  secondsLeft: number,
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  if (room.phase !== 'drawing') return room;
  if (room.revealedHintsCount === 0 && secondsLeft <= GD_CONSTANTS.hint1ThresholdSec) {
    return {
      ...room,
      revealedHintsCount: 1,
      categoryHint: `${entry.category} | ${entry.hint1}`,
      messages: [
        ...room.messages.slice(-46),
        {
          id: `hint1-${nowMs}`,
          kind: 'hint',
          text: `Hint 1: ${entry.hint1}`,
          timestamp: nowMs,
        },
      ],
      updatedAt: nowMs,
    };
  }
  if (room.revealedHintsCount === 1 && secondsLeft <= GD_CONSTANTS.hint2ThresholdSec) {
    return {
      ...room,
      revealedHintsCount: 2,
      categoryHint: `${entry.category} | ${entry.hint2}`,
      messages: [
        ...room.messages.slice(-46),
        {
          id: `hint2-${nowMs}`,
          kind: 'hint',
          text: `Hint 2: ${entry.hint2}`,
          timestamp: nowMs,
        },
      ],
      updatedAt: nowMs,
    };
  }
  return room;
}

export function finishRoundToSummary(
  room: GuessDrawingRoomState,
  secretWord: string,
  strokes: DrawingStroke[],
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  const drawer = room.players.find((p) => p.id === room.currentDrawerId);
  const guessers = room.players.filter(
    (p) => p.id !== room.currentDrawerId && !p.isSpectating,
  );
  const guessedCount = guessers.filter((p) => p.guessedCorrectly).length;

  return {
    ...room,
    phase: 'round_end',
    phaseDeadlineMs: nowMs + GD_CONSTANTS.roundEndDurationSec * 1000,
    revealedWord: secretWord,
    roundSummary: {
      word: secretWord,
      category: room.categoryHint?.split('|')[0]?.trim() || 'General',
      drawerId: room.currentDrawerId ?? '',
      drawerName: drawer?.displayName ?? 'Drawer',
      guessedCount,
      totalGuessers: guessers.length,
      likesCount: 0,
      likedByPlayerIds: [],
      strokes: strokes.slice(-GD_CONSTANTS.canvasMaxStrokes),
      gifts: [],
    },
    messages: [
      ...room.messages.slice(-46),
      {
        id: `sys-${nowMs}-end`,
        kind: 'system',
        text: `Round over! Answer: ${secretWord}`,
        timestamp: nowMs,
      },
    ],
    updatedAt: nowMs,
  };
}

export function advanceAfterRoundEnd(
  room: GuessDrawingRoomState,
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  const nextIdx = room.currentDrawerIndex + 1;
  if (nextIdx >= room.turnOrderIds.length) {
    return {
      ...room,
      phase: 'game_over',
      phaseDeadlineMs: null,
      updatedAt: nowMs,
    };
  }
  return beginChoosingWord(room, nextIdx, pickWordChoices(), nowMs);
}

export function computeGameOverRankings(
  room: GuessDrawingRoomState,
): GuessDrawingRankingRow[] {
  const xpSchedule = [40, 30, 22, 16, 12, 10];
  const sorted = [...room.players]
    .filter((p) => !p.isSpectating)
    .sort((a, b) => b.score - a.score || a.seatNumber - b.seatNumber);
  return sorted.map((p, idx) => ({
    place: idx + 1,
    playerId: p.id,
    displayName: p.displayName,
    avatarId: p.avatarId,
    dpUri: p.dpUri,
    score: p.score,
    xpEarned: xpSchedule[Math.min(idx, xpSchedule.length - 1)],
  }));
}

export function resetGuessDrawingToLobby(
  room: GuessDrawingRoomState,
  nowMs: number = Date.now(),
): GuessDrawingRoomState {
  return {
    ...room,
    phase: 'lobby',
    phaseDeadlineMs: null,
    roundNumber: 0,
    turnOrderIds: [],
    currentDrawerIndex: 0,
    currentDrawerId: null,
    wordLengthHint: null,
    categoryHint: null,
    revealedHintsCount: 0,
    wordChoices: [],
    revealedWord: null,
    strokes: [],
    roundSummary: null,
    players: room.players.map((p) => ({
      ...p,
      isReady: false,
      score: 0,
      roundPoints: 0,
      guessedCorrectly: false,
      lastWrongGuess: null,
    })),
    updatedAt: nowMs,
  };
}
