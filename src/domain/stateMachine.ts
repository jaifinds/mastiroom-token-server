import { GAME_ROOM_CONFIG } from '@/constants';
import type { GamePhase } from '@/types';

/**
 * Strict Finite-State Machine for SpyVoice:
 * LOBBY -> CATEGORY_VOTE -> WORD_REVEAL -> DISCUSSION -> PLAYER_VOTE -> RESULTS -> NEXT_ROUND
 * NEXT_ROUND transitions back to CATEGORY_VOTE (new round) or LOBBY (reset room).
 * Any transition not explicitly listed here MUST be rejected.
 */
export const ALLOWED_TRANSITIONS: Readonly<Record<GamePhase, readonly GamePhase[]>> = {
  LOBBY: ['CATEGORY_VOTE'],
  CATEGORY_VOTE: ['WORD_REVEAL', 'LOBBY'],
  WORD_REVEAL: ['DISCUSSION', 'LOBBY'],
  DISCUSSION: ['PLAYER_VOTE', 'LOBBY'],
  PLAYER_VOTE: ['RESULTS', 'LOBBY'],
  RESULTS: ['NEXT_ROUND', 'LOBBY'],
  NEXT_ROUND: ['CATEGORY_VOTE', 'LOBBY'],
};

export interface TransitionGuardContext {
  playerCount?: number;
  readyCount?: number;
  isOwner?: boolean;
  activeCategory?: string | null;
  hasWordAssignments?: boolean;
}

export interface TransitionResult {
  ok: boolean;
  from: GamePhase;
  to: GamePhase;
  nextPhase: GamePhase;
  reason?: string;
}

export class InvalidStateTransitionError extends Error {
  public readonly from: GamePhase;
  public readonly to: GamePhase;

  constructor(from: GamePhase, to: GamePhase, reason: string) {
    super(`Invalid transition from ${from} to ${to}: ${reason}`);
    this.name = 'InvalidStateTransitionError';
    this.from = from;
    this.to = to;
  }
}

export function canTransition(from: GamePhase, to: GamePhase): boolean {
  const allowed = ALLOWED_TRANSITIONS[from];
  return allowed.includes(to);
}

export function transitionGamePhase(
  from: GamePhase,
  to: GamePhase,
  context: TransitionGuardContext = {},
): TransitionResult {
  if (!canTransition(from, to)) {
    return {
      ok: false,
      from,
      to,
      nextPhase: from,
      reason: `Transition ${from} -> ${to} is not permitted by the MastiRoom state machine.`,
    };
  }

  // Domain guards for forward gameplay transitions
  if (from === 'LOBBY' && to === 'CATEGORY_VOTE') {
    const playerCount = context.playerCount ?? 0;
    const readyCount = context.readyCount ?? 0;
    if (playerCount < GAME_ROOM_CONFIG.minPlayers) {
      return {
        ok: false,
        from,
        to,
        nextPhase: from,
        reason: `At least ${GAME_ROOM_CONFIG.minPlayers} players are required to start category voting.`,
      };
    }
    if (playerCount > GAME_ROOM_CONFIG.maxPlayers) {
      return {
        ok: false,
        from,
        to,
        nextPhase: from,
        reason: `Rooms support at most ${GAME_ROOM_CONFIG.maxPlayers} players.`,
      };
    }
    if (readyCount < playerCount) {
      return {
        ok: false,
        from,
        to,
        nextPhase: from,
        reason: 'All players in the lobby must be ready before starting.',
      };
    }
  }

  if (from === 'CATEGORY_VOTE' && to === 'WORD_REVEAL') {
    if (!context.activeCategory) {
      return {
        ok: false,
        from,
        to,
        nextPhase: from,
        reason: 'A winning category must be selected before revealing words.',
      };
    }
  }

  if (from === 'WORD_REVEAL' && to === 'DISCUSSION') {
    if (context.hasWordAssignments === false) {
      return {
        ok: false,
        from,
        to,
        nextPhase: from,
        reason: 'Secret words must be assigned before starting discussion.',
      };
    }
  }

  return {
    ok: true,
    from,
    to,
    nextPhase: to,
  };
}

export function assertTransition(
  from: GamePhase,
  to: GamePhase,
  context: TransitionGuardContext = {},
): GamePhase {
  const result = transitionGamePhase(from, to, context);
  if (!result.ok) {
    throw new InvalidStateTransitionError(from, to, result.reason ?? 'Disallowed transition.');
  }
  return result.nextPhase;
}
