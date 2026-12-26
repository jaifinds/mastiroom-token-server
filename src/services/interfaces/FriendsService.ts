import type { FriendActionResult, FriendEntry } from '@/types';

/**
 * Contract for friends list, add-by-tag/ID, presence & room invites
 * (Mock offline now -> Firestore / Cloud Functions social graph later).
 */
export interface FriendsService {
  getFriends(): FriendEntry[];
  hydrateForUser?(uid: string): Promise<void>;
  getSuggestedPlayers(): FriendEntry[];
  subscribe(listener: (friends: FriendEntry[]) => void): () => void;
  addFriendByTag(
    tagOrId: string,
    currentPlayerId: string,
    currentPlayerTag: string,
  ): Promise<FriendActionResult>;
  removeFriend(friendId: string): Promise<void>;
  inviteFriendToRoom(friendId: string, roomCode: string): Promise<FriendActionResult>;
}
