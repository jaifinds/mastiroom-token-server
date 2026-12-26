import { useCallback, useEffect, useRef, useState } from 'react';
import { services } from '@/services/ServiceContainer';
import type { FriendActionResult, FriendEntry, PlayerProfile } from '@/types';

export function useFriends(player: PlayerProfile | null) {
  const [friends, setFriends] = useState<FriendEntry[]>(() => services.friends.getFriends());
  const [suggested, setSuggested] = useState<FriendEntry[]>(() =>
    services.friends.getSuggestedPlayers(),
  );
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const unsub = services.friends.subscribe((next) => {
      if (!mountedRef.current) return;
      setFriends(next);
      setSuggested(services.friends.getSuggestedPlayers());
    });
    return () => {
      mountedRef.current = false;
      unsub();
    };
  }, []);

  // Hydrate real Firestore friends & registered players when authenticated user changes
  useEffect(() => {
    if (!player?.id) return;
    void services.friends.hydrateForUser?.(player.id);
  }, [player?.id]);

  const clearFeedback = useCallback(() => setFeedback(null), []);

  const addFriendByTag = useCallback(
    async (tagOrId: string): Promise<FriendActionResult> => {
      if (!player) {
        return { ok: false, errorMessage: 'Sign in first to add friends.' };
      }
      const res = await services.friends.addFriendByTag(tagOrId, player.id, player.playerTag);
      if (mountedRef.current) {
        setFeedback(
          res.ok
            ? {
                kind: 'success',
                message: `Added ${res.friend?.displayName ?? 'player'} to your friends!`,
              }
            : { kind: 'error', message: res.errorMessage ?? 'Could not add friend.' },
        );
      }
      return res;
    },
    [player],
  );

  const removeFriend = useCallback(async (friendId: string) => {
    await services.friends.removeFriend(friendId);
    if (mountedRef.current) {
      setFeedback({ kind: 'success', message: 'Removed from friends list.' });
    }
  }, []);

  const inviteFriend = useCallback(async (friendId: string, roomCode: string) => {
    const res = await services.friends.inviteFriendToRoom(friendId, roomCode);
    if (mountedRef.current) {
      setFeedback(
        res.ok
          ? {
              kind: 'success',
              message: `Invite to ${roomCode} sent to ${res.friend?.displayName ?? 'friend'}!`,
            }
          : { kind: 'error', message: res.errorMessage ?? 'Invite failed.' },
      );
    }
    return res;
  }, []);

  return {
    friends,
    suggested,
    feedback,
    clearFeedback,
    addFriendByTag,
    removeFriend,
    inviteFriend,
  };
}
