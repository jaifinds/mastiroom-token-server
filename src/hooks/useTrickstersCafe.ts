import { useCallback, useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import { TRICKSTERS_CONSTANTS, getTrickstersSfxCue } from '@/domain/trickstersCafe';
import { DEFAULT_TRICKSTERS_PREFS } from '@/services/firebase/FirebaseTrickstersCafeService';
import type { TrickstersCafeService } from '@/services/interfaces/TrickstersCafeService';
import { services } from '@/services/ServiceContainer';
import type { PlayerProfile } from '@/types';
import type {
  TrickstersCard,
  TrickstersMode,
  TrickstersPreferences,
  TrickstersRoomState,
} from '@/types/tricksters';

/**
 * React controller hook for Tricksters Cafe (4-player bluffing card game, Rules 1–4 / 02:31).
 * Connects strictly to the real Firestore TrickstersCafeService when online (zero fake bots/rooms).
 */
export function useTrickstersCafe(
  player: PlayerProfile | null,
  equippedAvatarId: string,
  serviceOverride?: TrickstersCafeService | null,
) {
  const svc = serviceOverride ?? services.tricksters ?? null;
  const [room, setRoom] = useState<TrickstersRoomState | null>(null);
  const [myHand, setMyHand] = useState<TrickstersCard[]>([]);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [isCheckingHand, setIsCheckingHand] = useState(false);
  const [mode, setMode] = useState<TrickstersMode>('standard');
  const [noStrangers, setNoStrangers] = useState(false);
  const [prefs, setPrefs] = useState<TrickstersPreferences>(DEFAULT_TRICKSTERS_PREFS);
  const [isBusy, setIsBusy] = useState(false);
  const [lastSfxLabel, setLastSfxLabel] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!svc) return;
    let active = true;
    void svc.loadPreferences().then((loaded) => {
      if (active) setPrefs(loaded);
    });
    return () => {
      active = false;
    };
  }, [svc]);

  useEffect(() => {
    return () => {
      unsubRef.current?.();
      unsubRef.current = null;
    };
  }, []);

  const refreshHand = useCallback(
    async (roomId: string) => {
      if (!svc || !player) return;
      const hand = await svc.getMyHand(roomId, player.id);
      setMyHand(hand);
      setSelectedCardIds((prev) => prev.filter((id) => hand.some((c) => c.id === id)));
    },
    [player, svc],
  );

  const attachRoom = useCallback(
    (initial: TrickstersRoomState) => {
      unsubRef.current?.();
      setRoom(initial);
      setSelectedCardIds([]);
      setIsCheckingHand(false);
      if (svc) {
        unsubRef.current = svc.subscribeRoom(initial.roomId, (next) => {
          setRoom(next);
          if (next && next.phase !== 'MATCHMAKING') {
            void refreshHand(next.roomId);
          }
        });
      }
      if (initial.phase !== 'MATCHMAKING') {
        void refreshHand(initial.roomId);
      }
    },
    [refreshHand, svc],
  );

  const updatePrefs = useCallback(
    (patch: Partial<TrickstersPreferences>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        if (svc) void svc.savePreferences(next);
        return next;
      });
    },
    [svc],
  );

  const startMatching = useCallback(
    async (targetMode?: TrickstersMode, isPrivateOverride?: boolean): Promise<boolean> => {
      if (!player) {
        setErrorMessage('Sign in first to play Tricksters Cafe.');
        return false;
      }
      if (!svc) {
        setErrorMessage(
          'Live Tricksters Cafe tables require Firebase Firestore. Verify EXPO_PUBLIC_USE_MOCK_SERVICES=false.',
        );
        return false;
      }
      const chosenMode = targetMode ?? mode;
      const fee =
        chosenMode === 'gold'
          ? TRICKSTERS_CONSTANTS.goldEntryFee
          : TRICKSTERS_CONSTANTS.standardEntryFee;
      if (fee > 0 && services.economy.getWallet().balance < fee) {
        setErrorMessage(`Need ${fee} Coins to enter Gold Mode. Watch an ad to earn coins!`);
        return false;
      }
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const joined = await svc.matchOrCreateRoom(
          chosenMode,
          {
            id: player.id,
            displayName: player.displayName,
            avatarId: equippedAvatarId,
            dpUri: player.dpUri,
            rank: player.rank,
            level: player.level,
            hatId: prefs.hatId,
          },
          isPrivateOverride ?? noStrangers,
        );
        attachRoom(joined);
        return true;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not join a table.');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [attachRoom, equippedAvatarId, mode, noStrangers, player, prefs.hatId, svc],
  );

  const joinByCode = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      if (!player) return { ok: false, error: 'Sign in first.' };
      if (!svc) {
        return {
          ok: false,
          error: 'Live Tricksters Cafe tables require Firebase Firestore.',
        };
      }
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const res = await svc.joinRoomByCode(code, {
          id: player.id,
          displayName: player.displayName,
          avatarId: equippedAvatarId,
          dpUri: player.dpUri,
          rank: player.rank,
          level: player.level,
          hatId: prefs.hatId,
        });
        if (!res.ok) {
          setErrorMessage(res.error);
          return res;
        }
        attachRoom(res.room);
        return { ok: true };
      } finally {
        setIsBusy(false);
      }
    },
    [attachRoom, equippedAvatarId, player, prefs.hatId, svc],
  );

  const leaveTable = useCallback(async () => {
    unsubRef.current?.();
    unsubRef.current = null;
    if (svc && room && player) {
      await svc.leaveRoom(room.roomId, player.id);
    }
    setRoom(null);
    setMyHand([]);
    setSelectedCardIds([]);
    setIsCheckingHand(false);
  }, [player, room, svc]);

  const startTableNow = useCallback(async () => {
    if (!svc || !room || !player) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const next = await svc.startRound(room.roomId, player.id);
      setRoom(next);
      await refreshHand(next.roomId);
      if (prefs.vibrationEnabled) Vibration.vibrate(40);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start table.');
    } finally {
      setIsBusy(false);
    }
  }, [player, prefs.vibrationEnabled, refreshHand, room, svc]);

  const toggleCardSelection = useCallback((cardId: string) => {
    setSelectedCardIds((prev) => {
      if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
      if (prev.length >= TRICKSTERS_CONSTANTS.maxPlayCount) return prev;
      return [...prev, cardId];
    });
  }, []);

  const playSelectedCards = useCallback(async () => {
    if (!svc || !room || !player || selectedCardIds.length === 0) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const next = await svc.playCards(room.roomId, player.id, selectedCardIds);
      setRoom(next);
      setSelectedCardIds([]);
      await refreshHand(next.roomId);
      const cue = getTrickstersSfxCue('card_play', prefs.sfxVolume);
      if (cue.shouldPlay) setLastSfxLabel('Card snap');
      if (prefs.vibrationEnabled) Vibration.vibrate(30);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not play cards.');
    } finally {
      setIsBusy(false);
    }
  }, [player, prefs.sfxVolume, prefs.vibrationEnabled, refreshHand, room, selectedCardIds, svc]);

  const questionPreviousPlayer = useCallback(async () => {
    if (!svc || !room || !player) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const next = await svc.questionPrevious(room.roomId, player.id);
      setRoom(next);
      const cue = getTrickstersSfxCue(
        next.revealResult?.questionSucceeded ? 'reveal_bluff' : 'reveal_ok',
        prefs.sfxVolume,
      );
      if (cue.shouldPlay) {
        setLastSfxLabel(next.revealResult?.questionSucceeded ? 'Bluff caught!' : 'Cards matched!');
      }
      if (prefs.vibrationEnabled) Vibration.vibrate([0, 45, 45, 45]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not challenge.');
    } finally {
      setIsBusy(false);
    }
  }, [player, prefs.sfxVolume, prefs.vibrationEnabled, room, svc]);

  const proceedToFusePenalty = useCallback(async () => {
    if (!svc || !room) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const next = await svc.advanceToPenalty(room.roomId);
      setRoom(next);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to proceed to penalty.');
    } finally {
      setIsBusy(false);
    }
  }, [room, svc]);

  const cutFuseWire = useCallback(
    async (wireIndex: number) => {
      if (!svc || !room || !player) return;
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const next = await svc.cutFuse(room.roomId, player.id, wireIndex);
        setRoom(next);
        const exploded = Boolean(next.fuseState?.exploded);
        const cue = getTrickstersSfxCue(exploded ? 'explosion' : 'safe_cut', prefs.sfxVolume);
        if (cue.shouldPlay) {
          setLastSfxLabel(exploded ? 'BOOM! Explosion' : 'Snip! Safe wire');
        }
        if (prefs.vibrationEnabled) {
          Vibration.vibrate(exploded ? [0, 140, 60, 160] : 50);
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not cut fuse.');
      } finally {
        setIsBusy(false);
      }
    },
    [player, prefs.sfxVolume, prefs.vibrationEnabled, room, svc],
  );

  const dealNextRound = useCallback(async () => {
    if (!svc || !room) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const next = await svc.startNextRound(room.roomId);
      setRoom(next);
      setSelectedCardIds([]);
      setIsCheckingHand(false);
      setLastSfxLabel(null);
      await refreshHand(next.roomId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not start next round.');
    } finally {
      setIsBusy(false);
    }
  }, [refreshHand, room, svc]);

  const matchAgain = useCallback(async () => {
    if (!svc || !room) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const next = await svc.matchAgain(room.roomId);
      setRoom(next);
      setSelectedCardIds([]);
      setIsCheckingHand(false);
      setLastSfxLabel(null);
      await refreshHand(next.roomId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not start rematch.');
    } finally {
      setIsBusy(false);
    }
  }, [refreshHand, room, svc]);

  const sendBulletComment = useCallback(
    async (text: string) => {
      if (!svc || !room || !player || !text.trim()) return;
      try {
        await svc.sendBulletComment(room.roomId, player.id, player.displayName, text);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Comment failed.');
      }
    },
    [player, room, svc],
  );

  return {
    room,
    myHand,
    selectedCardIds,
    isCheckingHand,
    setIsCheckingHand,
    mode,
    setMode,
    noStrangers,
    setNoStrangers,
    prefs,
    updatePrefs,
    isBusy,
    errorMessage,
    clearError: () => setErrorMessage(null),
    startMatching,
    joinByCode,
    leaveTable,
    startTableNow,
    toggleCardSelection,
    playSelectedCards,
    questionPreviousPlayer,
    proceedToFusePenalty,
    cutFuseWire,
    dealNextRound,
    matchAgain,
    lastSfxLabel,
    sendBulletComment,
  };
}
