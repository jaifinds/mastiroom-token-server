import { stripDangerousKeys } from '@/security';
import type { FriendsService } from '@/services/interfaces';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type { FriendActionResult, FriendEntry, RankTier } from '@/types';
import type { FirestoreDriver } from './firebaseTypes';

/**
 * Production Cloud Firestore FriendsService.
 * ZERO seeded/mock friends or fake discoverable players — reads strictly from
 * `users_private/{uid}/friends` and real `public_profiles` documents.
 */
export class FirebaseFriendsService implements FriendsService {
  private readonly firestore: FirestoreDriver;
  private uid: string | null = null;
  private friends: FriendEntry[] = [];
  private suggested: FriendEntry[] = [];
  private listeners = new Set<(friends: FriendEntry[]) => void>();

  constructor(firestore: FirestoreDriver) {
    this.firestore = firestore;
  }

  private emit(): void {
    const snap = this.getFriends();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  async hydrateForUser(uid: string): Promise<void> {
    this.uid = uid;
    try {
      const [friendDocs, profileDocs] = await Promise.all([
        this.firestore.queryCollection<Record<string, unknown>>(`users_private/${uid}/friends`),
        this.firestore.queryCollection<Record<string, unknown>>('public_profiles'),
      ]);

      this.friends = friendDocs.map((d) => ({
        id: typeof d.data.id === 'string' ? d.data.id : d.id,
        playerTag: typeof d.data.playerTag === 'string' ? d.data.playerTag : '',
        displayName: typeof d.data.displayName === 'string' ? d.data.displayName : 'Player',
        avatarId: typeof d.data.avatarId === 'string' ? d.data.avatarId : 'av-sky',
        badgeId: typeof d.data.badgeId === 'string' ? d.data.badgeId : 'bd-mic',
        rank: (typeof d.data.rank === 'string' ? d.data.rank : 'Gold') as RankTier,
        level: typeof d.data.level === 'number' ? d.data.level : 1,
        status: 'online',
        roomCode: typeof d.data.roomCode === 'string' ? d.data.roomCode : null,
        isFriend: true,
        invitedRoomCode: typeof d.data.invitedRoomCode === 'string' ? d.data.invitedRoomCode : null,
      }));

      const friendIds = new Set(this.friends.map((f) => f.id));
      this.suggested = profileDocs
        .filter((d) => d.id !== uid && !friendIds.has(d.id))
        .slice(0, 20)
        .map((d) => ({
          id: d.id,
          playerTag: typeof d.data.playerTag === 'string' ? d.data.playerTag : '',
          displayName: typeof d.data.displayName === 'string' ? d.data.displayName : 'Player',
          avatarId: typeof d.data.avatarId === 'string' ? d.data.avatarId : 'av-sky',
          badgeId: typeof d.data.badgeId === 'string' ? d.data.badgeId : 'bd-mic',
          rank: (typeof d.data.rank === 'string' ? d.data.rank : 'Gold') as RankTier,
          level: typeof d.data.level === 'number' ? d.data.level : 1,
          status: 'online',
          roomCode: null,
          isFriend: false,
          invitedRoomCode: null,
        }));
    } catch (err) {
      reportAppError('friends.hydrateForUser', err);
      this.friends = [];
      this.suggested = [];
    }
    this.emit();
  }

  getFriends(): FriendEntry[] {
    return this.friends.map((f) => ({ ...f }));
  }

  getSuggestedPlayers(): FriendEntry[] {
    const existingIds = new Set(this.friends.map((f) => f.id));
    return this.suggested.filter((s) => !existingIds.has(s.id)).map((s) => ({ ...s }));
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
        errorMessage: 'Enter a valid player tag (e.g., SPY-2041) or UID.',
      };
    }

    if (query === currentPlayerId.toUpperCase() || query === currentPlayerTag.toUpperCase()) {
      return {
        ok: false,
        errorCode: 'SELF_ADD',
        errorMessage: 'You cannot add yourself as a friend.',
      };
    }

    if (
      this.friends.some(
        (f) => f.playerTag.toUpperCase() === query || f.id.toUpperCase() === query,
      )
    ) {
      return {
        ok: false,
        errorCode: 'ALREADY_FRIENDS',
        errorMessage: 'Already on your friends list.',
      };
    }

    const byTag = await this.firestore.queryCollection<Record<string, unknown>>(
      'public_profiles',
      [{ field: 'playerTag', op: '==', value: query }],
    );
    const directDoc =
      byTag.length === 0
        ? await this.firestore.getDoc<Record<string, unknown>>(`public_profiles/${tagOrId.trim()}`)
        : null;

    const match =
      byTag[0] ?? (directDoc ? { id: tagOrId.trim(), data: directDoc } : null);

    if (!match || match.id === currentPlayerId) {
      return {
        ok: false,
        errorCode: 'NOT_FOUND',
        errorMessage: `No registered player found for "${query}".`,
      };
    }

    const entry: FriendEntry = {
      id: match.id,
      playerTag: typeof match.data.playerTag === 'string' ? match.data.playerTag : query,
      displayName: typeof match.data.displayName === 'string' ? match.data.displayName : 'Player',
      avatarId: typeof match.data.avatarId === 'string' ? match.data.avatarId : 'av-sky',
      badgeId: typeof match.data.badgeId === 'string' ? match.data.badgeId : 'bd-mic',
      rank: (typeof match.data.rank === 'string' ? match.data.rank : 'Gold') as RankTier,
      level: typeof match.data.level === 'number' ? match.data.level : 1,
      status: 'online',
      roomCode: null,
      isFriend: true,
      invitedRoomCode: null,
    };

    const ownerUid = this.uid ?? currentPlayerId;
    await this.firestore.setDoc(
      `users_private/${ownerUid}/friends/${entry.id}`,
      stripDangerousKeys(entry as unknown as Record<string, unknown>),
      true,
    );
    this.friends = [entry, ...this.friends];
    this.emit();
    return { ok: true, friend: { ...entry } };
  }

  async removeFriend(friendId: string): Promise<void> {
    if (this.uid) {
      await this.firestore.deleteDoc(`users_private/${this.uid}/friends/${friendId}`);
    }
    this.friends = this.friends.filter((f) => f.id !== friendId);
    this.emit();
  }

  async inviteFriendToRoom(friendId: string, roomCode: string): Promise<FriendActionResult> {
    const target = this.friends.find((f) => f.id === friendId);
    if (!target) {
      return { ok: false, errorCode: 'NOT_FOUND', errorMessage: 'Friend not found.' };
    }
    const updated: FriendEntry = { ...target, invitedRoomCode: roomCode };
    if (this.uid) {
      const inviteId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        await Promise.all([
          this.firestore.setDoc(
            `users_private/${this.uid}/friends/${friendId}`,
            { invitedRoomCode: roomCode },
            true,
          ),
          // Deliver real invite into recipient's inbox subcollection (matches firestore.rules)
          this.firestore.setDoc(`users_private/${friendId}/invites/${inviteId}`, {
            fromUid: this.uid,
            roomCode,
            createdAt: Date.now(),
          }),
        ]);
      } catch (err) {
        reportAppError('friends.inviteFriendToRoom', err);
        return {
          ok: false,
          errorMessage: 'Could not deliver room invite. Please check your connection and try again.',
        };
      }
    }
    this.friends = this.friends.map((f) => (f.id === friendId ? updated : f));
    this.emit();
    return { ok: true, friend: { ...updated } };
  }
}
