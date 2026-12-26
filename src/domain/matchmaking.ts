import type { ActiveRoomSummary, RoomMode } from '@/types';

export interface MatchmakingCriteria {
  mode: RoomMode;
  isWordlessSpy: boolean;
  entryFee: number;
  excludeRoomId?: string | null;
}

/**
 * Pure smart-matchmaking selector:
 * - Keeps ONLY public LOBBY rooms with open capacity (`playerCount < maxPlayers`)
 *   matching the requested mode/wordless flag/entry fee.
 * - Sorts by MOST players first (`playerCount` descending) so a 5/6 room fills
 *   before a 2/6 room (deterministic tie-break by roomCode ascending).
 */
export function selectBestJoinableRooms(
  rooms: readonly ActiveRoomSummary[],
  criteria: MatchmakingCriteria,
): ActiveRoomSummary[] {
  return rooms
    .filter((room) => {
      if (criteria.excludeRoomId && room.roomId === criteria.excludeRoomId) return false;
      if (room.phase !== 'LOBBY') return false;
      if (room.playerCount >= room.maxPlayers) return false;
      if (room.mode !== criteria.mode) return false;
      if (Boolean(room.isWordlessSpy) !== Boolean(criteria.isWordlessSpy)) return false;
      if (room.entryFee !== undefined && room.entryFee !== criteria.entryFee) return false;
      return true;
    })
    .sort((a, b) => {
      if (b.playerCount !== a.playerCount) {
        return b.playerCount - a.playerCount;
      }
      return a.roomCode.localeCompare(b.roomCode);
    });
}

/**
 * Clean, minimal room ID header with zero round/currency clutter.
 */
export function formatCleanRoomHeader(roomCode: string): string {
  const clean = roomCode.trim().toUpperCase();
  return `Room ID: ${clean}`;
}
