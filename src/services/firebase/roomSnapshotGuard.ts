import { HIDE_AND_SEEK_CONSTANTS } from '@/domain/hideAndSeek';
import type {
  HideAndSeekPhase,
  HideAndSeekPlayerPosEntry,
  HideAndSeekRoomState,
} from '@/types/hideAndSeek';

const VALID_HS_PHASES = new Set<HideAndSeekPhase>([
  'lobby',
  'role_intro',
  'hiding',
  'searching',
  'spectating',
  'game_over',
]);

/**
 * Defensive normalizer for Firestore Hide and Seek snapshots.
 * Prevents crashes from partial, stale, or malformed remote documents and
 * overlays per-player map-keyed position updates (`playerPosMap`) so concurrent
 * movers never clobber one another via last-write-wins on the `players` array.
 */
export function normalizeHideAndSeekRoom(
  raw: Record<string, unknown> | null | undefined,
): HideAndSeekRoomState | null {
  if (!raw || typeof raw.roomId !== 'string' || raw.roomId.length === 0) {
    return null;
  }
  const phase: HideAndSeekPhase =
    typeof raw.phase === 'string' && VALID_HS_PHASES.has(raw.phase as HideAndSeekPhase)
      ? (raw.phase as HideAndSeekPhase)
      : 'lobby';

  const rawPosMap =
    raw.playerPosMap && typeof raw.playerPosMap === 'object'
      ? (raw.playerPosMap as Record<string, HideAndSeekPlayerPosEntry>)
      : undefined;
  const rawPlayers = Array.isArray(raw.players)
    ? (raw.players as HideAndSeekRoomState['players'])
    : [];
  const mergedPlayers = rawPosMap
    ? rawPlayers.map((p) => {
        const entry = rawPosMap[p.id];
        if (
          !entry ||
          typeof entry.x !== 'number' ||
          typeof entry.z !== 'number' ||
          typeof entry.updatedAt !== 'number'
        ) {
          return p;
        }
        if (typeof p.lastSeenAt === 'number' && entry.updatedAt < p.lastSeenAt) {
          return p;
        }
        return {
          ...p,
          position: { x: entry.x, y: typeof entry.y === 'number' ? entry.y : 0, z: entry.z },
          yaw: typeof entry.yaw === 'number' ? entry.yaw : p.yaw,
          isMoving: typeof entry.isMoving === 'boolean' ? entry.isMoving : p.isMoving,
          lastSeenAt: entry.updatedAt,
        };
      })
    : rawPlayers;

  return {
    roomId: raw.roomId,
    roomCode: typeof raw.roomCode === 'string' ? raw.roomCode : '',
    roomNumber: typeof raw.roomNumber === 'string' ? raw.roomNumber : '101',
    isPublic: typeof raw.isPublic === 'boolean' ? raw.isPublic : true,
    ownerPlayerId: typeof raw.ownerPlayerId === 'string' ? raw.ownerPlayerId : '',
    phase,
    phaseDeadlineMs: typeof raw.phaseDeadlineMs === 'number' ? raw.phaseDeadlineMs : null,
    roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : 0,
    players: mergedPlayers,
    minPlayersToStart:
      typeof raw.minPlayersToStart === 'number'
        ? raw.minPlayersToStart
        : HIDE_AND_SEEK_CONSTANTS.minPlayersToStart,
    maxPlayers:
      typeof raw.maxPlayers === 'number' ? raw.maxPlayers : HIDE_AND_SEEK_CONSTANTS.maxPlayers,
    killFeed: Array.isArray(raw.killFeed) ? (raw.killFeed as HideAndSeekRoomState['killFeed']) : [],
    winnerTeam:
      raw.winnerTeam === 'hiders' || raw.winnerTeam === 'seekers' ? raw.winnerTeam : null,
    underAttackByPlayerId:
      raw.underAttackByPlayerId && typeof raw.underAttackByPlayerId === 'object'
        ? (raw.underAttackByPlayerId as Record<string, number>)
        : {},
    xrayPulseByPlayerId:
      raw.xrayPulseByPlayerId && typeof raw.xrayPulseByPlayerId === 'object'
        ? (raw.xrayPulseByPlayerId as Record<string, number>)
        : {},
    playerPosMap: rawPosMap,
    emotes: Array.isArray(raw.emotes) ? (raw.emotes as HideAndSeekRoomState['emotes']) : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}
