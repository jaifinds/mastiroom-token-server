import type { GamePhase } from '@/types/game';
import type { TrickstersPhase } from '@/types/tricksters';

/** Affordable Spark-plan heartbeat interval while active inside a room/table. */
export const HEARTBEAT_INTERVAL_MS = 10_000;

/** Players in LOBBY / MATCHMAKING whose heartbeat is older than 20s are pruned as ghosts. */
export const STALE_LOBBY_TIMEOUT_MS = 20_000;

/** Active match rejoin prompts stay valid for up to 20 minutes after background/kill. */
export const ACTIVE_MATCH_MAX_AGE_MS = 20 * 60_000;

export type PresenceGameKind = 'spy' | 'tricksters' | 'hide_and_seek' | 'guess_drawing';

export interface ActiveMatchSession {
  game: PresenceGameKind;
  roomId: string;
  roomCode: string;
  playerId: string;
  phase: string;
  savedAt: number;
}

export function isSpyMatchActivePhase(phase: GamePhase | string): boolean {
  return (
    phase === 'CATEGORY_VOTE' ||
    phase === 'WORD_REVEAL' ||
    phase === 'DISCUSSION' ||
    phase === 'PLAYER_VOTE'
  );
}

export function isTrickstersMatchActivePhase(phase: TrickstersPhase | string): boolean {
  return (
    phase === 'ROUND_DEAL' ||
    phase === 'TURN_ACTIVE' ||
    phase === 'REVEAL' ||
    phase === 'PENALTY_FUSE' ||
    phase === 'ROUND_END'
  );
}

export function isHideAndSeekActivePhase(phase: string): boolean {
  return (
    phase === 'role_intro' ||
    phase === 'hiding' ||
    phase === 'searching' ||
    phase === 'spectating'
  );
}

export function isGuessDrawingActivePhase(phase: string): boolean {
  return phase === 'choosing_word' || phase === 'drawing' || phase === 'round_end';
}

/**
 * Core app-close/background presence rule across all four games:
 * - Pre-match / lobby / matchmaking / post-match -> `'auto_kick'` (no ghost seats!)
 * - Active match in progress -> `'keep_and_rejoin'` (preserve seat + prompt Rejoin on reopen!)
 */
export function resolveBackgroundPresenceAction(
  game: PresenceGameKind,
  phase: string,
): 'auto_kick' | 'keep_and_rejoin' {
  const active =
    game === 'spy'
      ? isSpyMatchActivePhase(phase)
      : game === 'tricksters'
        ? isTrickstersMatchActivePhase(phase)
        : game === 'hide_and_seek'
          ? isHideAndSeekActivePhase(phase)
          : isGuessDrawingActivePhase(phase);
  return active ? 'keep_and_rejoin' : 'auto_kick';
}

/**
 * Prunes ghost players from a LOBBY / MATCHMAKING room whose `lastSeenAt` heartbeat
 * expired while the app was killed/closed. Never kicks `localPlayerId` or players
 * who do not yet have a `lastSeenAt` timestamp recorded (safe backward compatibility).
 */
export function pruneStaleLobbyPlayers<T extends { id: string; lastSeenAt?: number }>(
  players: readonly T[],
  localPlayerId: string | null,
  nowMs: number = Date.now(),
  timeoutMs: number = STALE_LOBBY_TIMEOUT_MS,
): { kept: T[]; removedIds: string[] } {
  const kept: T[] = [];
  const removedIds: string[] = [];

  for (const p of players) {
    const isLocal = localPlayerId !== null && p.id === localPlayerId;
    const isStale =
      !isLocal && typeof p.lastSeenAt === 'number' && nowMs - p.lastSeenAt > timeoutMs;
    if (isStale) {
      removedIds.push(p.id);
    } else {
      kept.push(p);
    }
  }
  return { kept, removedIds };
}

export function isSavedSessionExpired(
  session: ActiveMatchSession,
  nowMs: number = Date.now(),
): boolean {
  return nowMs - session.savedAt > ACTIVE_MATCH_MAX_AGE_MS;
}

/**
 * Validates whether a fetched remote room still warrants showing the Rejoin Popup
 * for `session.playerId`: room must exist, match must still be active, AND player
 * must still hold a seat inside the room.
 */
export function shouldPromptRejoinRoom(
  session: ActiveMatchSession,
  remote: {
    roomId: string;
    phase: string;
    players: ReadonlyArray<{ id: string }>;
  } | null,
  nowMs: number = Date.now(),
): boolean {
  if (!remote) return false;
  if (isSavedSessionExpired(session, nowMs)) return false;
  const stillActive =
    session.game === 'spy'
      ? isSpyMatchActivePhase(remote.phase)
      : session.game === 'tricksters'
        ? isTrickstersMatchActivePhase(remote.phase)
        : session.game === 'hide_and_seek'
          ? isHideAndSeekActivePhase(remote.phase)
          : isGuessDrawingActivePhase(remote.phase);
  if (!stillActive) return false;
  return remote.players.some((p) => p.id === session.playerId);
}
