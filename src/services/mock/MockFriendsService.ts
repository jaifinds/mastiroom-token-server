import { DISCOVERABLE_PLAYERS, SEED_FRIENDS } from '@/constants';
import type { FriendsService } from '@/services/interfaces';
import type { FriendActionResult, FriendEntry } from '@/types';

/**
 * Offline Mock FriendsService.
 * Supports browsing friends with online/in-room statuses, adding by player tag/ID,
 * duplicate & self-add validation, removing friends, and inviting friends into rooms.
 */
export class MockFriendsService implements FriendsService {
  private friends: FriendEntry[] = SEED_FRIENDS.map((f) => ({ ...f }));
  private directory: FriendEntry[] = DISCOVERABLE_PLAYERS.map((d) => ({ ...d }));
  private listeners = new Set<(friends: FriendEntry[]) => void>();

  private emit(): void {
    const snap = this.getFriends();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  getFriends(): FriendEntry[] {
    return this.friends.map((f) => ({ ...f }));
  }

  getSuggestedPlayers(): FriendEntry[] {
    const existingIds = new Set(this.friends.map((f) => f.id));
    return this.directory
      .filter((entry) => !existingIds.has(entry.id))
      .map((entry) => ({ ...entry, isFriend: false }));
  }

  subscribe(listener: (friends: FriendEntry[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.getFriends());
    return () => {
      this.listeners.delete(listener);
    };
  }

  async addFriendByTag(
    tagOrId: string,
    currentPlayerId: string,
    currentPlayerTag: string,
  ): Promise<FriendActionResult> {
    const query = tagOrId.trim().toUpperCase();
    if (query.length < 3) {
      return {
        ok: false,
        errorCode: 'INVALID_TAG',
        errorMessage: 'Enter a player tag (e.g., SPY-2041) or ID.',
      };
    }

    if (query === currentPlayerId.toUpperCase() || query === currentPlayerTag.toUpperCase()) {
      return {
        ok: false,
        errorCode: 'SELF_ADD',
        errorMessage: 'You cannot add yourself as a friend.',
      };
    }

    const already = this.friends.find(
      (f) =>
        f.playerTag.toUpperCase() === query ||
        f.id.toUpperCase() === query ||
        f.displayName.toUpperCase() === query,
    );
    if (already) {
      return {
        ok: false,
        errorCode: 'ALREADY_FRIENDS',
        errorMessage: `${already.displayName} is already on your friends list.`,
      };
    }

    const match = this.directory.find(
      (d) =>
        d.playerTag.toUpperCase() === query ||
        d.id.toUpperCase() === query ||
        d.displayName.toUpperCase() === query,
    );

    if (!match) {
      return {
        ok: false,
        errorCode: 'NOT_FOUND',
        errorMessage: `No player found for "${query}". Try a tag from Suggested Players (e.g., SPY-2041).`,
      };
    }

    const added: FriendEntry = { ...match, isFriend: true };
    this.friends = [added, ...this.friends];
    this.emit();
    return { ok: true, friend: { ...added } };
  }

  async removeFriend(friendId: string): Promise<void> {
    this.friends = this.friends.filter((f) => f.id !== friendId);
    this.emit();
  }

  async inviteFriendToRoom(friendId: string, roomCode: string): Promise<FriendActionResult> {
    const target = this.friends.find((f) => f.id === friendId);
    if (!target) {
      return {
        ok: false,
        errorCode: 'NOT_FOUND',
        errorMessage: 'Friend not found.',
      };
    }
    if (target.status === 'offline') {
      return {
        ok: false,
        errorCode: 'OFFLINE',
        errorMessage: `${target.displayName} is offline right now.`,
      };
    }

    const updated: FriendEntry = { ...target, invitedRoomCode: roomCode };
    this.friends = this.friends.map((f) => (f.id === friendId ? updated : f));
    this.emit();
    return { ok: true, friend: { ...updated } };
  }
}
