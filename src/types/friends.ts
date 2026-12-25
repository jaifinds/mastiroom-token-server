import type { RankTier } from './auth';

export type FriendStatus = 'online' | 'in_room' | 'offline';

export interface FriendEntry {
  id: string;
  playerTag: string;
  displayName: string;
  avatarId: string;
  badgeId: string;
  rank: RankTier;
  level: number;
  status: FriendStatus;
  roomCode: string | null;
  isFriend: boolean;
  invitedRoomCode: string | null;
}

export interface FriendActionResult {
  ok: boolean;
  friend?: FriendEntry;
  errorCode?: 'NOT_FOUND' | 'ALREADY_FRIENDS' | 'INVALID_TAG' | 'SELF_ADD' | 'OFFLINE';
  errorMessage?: string;
}
