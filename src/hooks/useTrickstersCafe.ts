import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  HEARTBEAT_INTERVAL_MS,
  resolveBackgroundPresenceAction,
} from '@/domain/matchPresence';
import {
  TURN_REACTION_TTL_MS,
  createTurnReactionEvent,
  type TurnReactionEvent,
} from '@/domain/turnReactions';
import { buildPublicCosmeticsFromWallet } from '@/domain/publicCosmetics';
import { TRICKSTERS_CONSTANTS, getTrickstersSfxCue } from '@/domain/trickstersCafe';
import { DEFAULT_TRICKSTERS_PREFS } from '@/services/firebase/FirebaseTrickstersCafeService';
import type { TrickstersCafeService } from '@/services/interfaces/TrickstersCafeService';
import { services } from '@/services/ServiceContainer';
import {
  clearActiveMatchSession,
  saveActiveMatchSession,
} from '@/services/storage/sessionStorage';
import { trickstersAudio } from '@/services/tricksters/trickstersAudio';
import { triggerTrickstersHaptic } from '@/services/tricksters/trickstersHaptics';
import type { PlayerProfile } from '@/types';
import type {
  TrickstersCard,
  TrickstersMode,
  TrickstersPlayerSeat,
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
  const [questionBurstKey, setQuestionBurstKey] = useState(0);
  const [playTossBurstKey, setPlayTossBurstKey] = useState(0);
  const [lastSfxLabel, setLastSfxLabel] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTurnReaction, setActiveTurnReaction] = useState<TurnReactionEvent | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!activeTurnReaction) return;
    const waitMs = Math.max(0, activeTurnReaction.expiresAtMs - Date.now());
    const t = setTimeout(() => setActiveTurnReaction(null), waitMs + 20);
    return () => clearTimeout(t);
  }, [activeTurnReaction]);

  useEffect(() => {
    void trickstersAudio.init(prefs.musicVolume, prefs.sfxVolume);
    return () => {
      trickstersAudio.dispose();
    };
    // Mount/unmount lifecycle only; slider changes call setMusicVolume/setSfxVolume directly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!svc) return;
    let active = true;
    void svc.loadPreferences().then((loaded) => {
      if (active) {
        setPrefs(loaded);
        trickstersAudio.setMusicVolume(loaded.musicVolume);
        trickstersAudio.setSfxVolume(loaded.sfxVolume);
      }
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
          if (!next) {
            setMyHand([]);
            setSelectedCardIds([]);
            setIsCheckingHand(false);
            setErrorMessage('This table was closed.');
            void clearActiveMatchSession();
            return;
          }
          if (next.phase !== 'MATCHMAKING') {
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
        if (patch.musicVolume !== undefined) {
          trickstersAudio.setMusicVolume(next.musicVolume);
        }
        if (patch.sfxVolume !== undefined) {
          trickstersAudio.setSfxVolume(next.sfxVolume);
        }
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
            gender: player.gender === 'custom' ? player.customGender : player.gender,
            hatId: prefs.hatId,
            equippedCosmetics: buildPublicCosmeticsFromWallet(services.economy.getWallet()),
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
          gender: player.gender === 'custom' ? player.customGender : player.gender,
          hatId: prefs.hatId,
          equippedCosmetics: buildPublicCosmeticsFromWallet(services.economy.getWallet()),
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
    void clearActiveMatchSession();
    setRoom(null);
    setMyHand([]);
    setSelectedCardIds([]);
    setIsCheckingHand(false);
  }, [player, room, svc]);

  const rejoinTable = useCallback(
    async (roomId: string): Promise<boolean> => {
      if (!svc || !player) return false;
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const fetched = await svc.fetchRoomForRejoin?.(roomId);
        if (!fetched || !fetched.players.some((p) => p.id === player.id)) {
          await clearActiveMatchSession();
          setErrorMessage('That match is no longer active.');
          return false;
        }
        attachRoom(fetched);
        await svc.sendHeartbeat?.(fetched.roomId, player.id);
        return true;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to rejoin table.');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [attachRoom, player, svc],
  );

  const leaveTableRef = useRef<(() => Promise<void>) | null>(null);
  const phaseRef = useRef<TrickstersRoomState['phase'] | null>(null);
  useEffect(() => {
    leaveTableRef.current = leaveTable;
  }, [leaveTable]);
  useEffect(() => {
    phaseRef.current = room?.phase ?? null;
  }, [room?.phase]);

  // Persist active match session for Rejoin Popup; clear in MATCHMAKING/GAME_OVER
  const roomIdForPresence = room?.roomId ?? null;
  const roomCodeForPresence = room?.roomCode ?? null;
  const roomPhaseForPresence = room?.phase ?? null;
  const playerIdForPresence = player?.id ?? null;

  useEffect(() => {
    if (!roomIdForPresence || !roomCodeForPresence || !roomPhaseForPresence || !playerIdForPresence) {
      return;
    }
    const action = resolveBackgroundPresenceAction('tricksters', roomPhaseForPresence);
    if (action === 'keep_and_rejoin') {
      void saveActiveMatchSession({
        game: 'tricksters',
        roomId: roomIdForPresence,
        roomCode: roomCodeForPresence,
        playerId: playerIdForPresence,
        phase: roomPhaseForPresence,
        savedAt: Date.now(),
      });
    } else {
      void clearActiveMatchSession();
    }
  }, [playerIdForPresence, roomCodeForPresence, roomIdForPresence, roomPhaseForPresence]);

  // Affordable 10s heartbeat (keyed on roomId/playerId, never on full `room` snapshot!)
  // + immediate auto-kick on background in MATCHMAKING/GAME_OVER
  useEffect(() => {
    if (!roomIdForPresence || !playerIdForPresence || !svc) return;

    void svc.sendHeartbeat?.(roomIdForPresence, playerIdForPresence);
    const hb = setInterval(() => {
      if (AppState.currentState === 'active') {
        void svc.sendHeartbeat?.(roomIdForPresence, playerIdForPresence);
      }
    }, HEARTBEAT_INTERVAL_MS);

    const appSub = AppState.addEventListener('change', (nextState) => {
      const currentPhase = phaseRef.current;
      if (nextState === 'background') {
        trickstersAudio.setPausedForBackground(true);
        if (currentPhase && resolveBackgroundPresenceAction('tricksters', currentPhase) === 'auto_kick') {
          void leaveTableRef.current?.();
        }
      } else if (nextState === 'active') {
        trickstersAudio.setPausedForBackground(false);
        void svc.sendHeartbeat?.(roomIdForPresence, playerIdForPresence);
        void refreshHand(roomIdForPresence);
      }
    });

    return () => {
      clearInterval(hb);
      appSub.remove();
    };
  }, [playerIdForPresence, refreshHand, roomIdForPresence, svc]);

  const startTableNow = useCallback(async () => {
    if (!svc || !room || !player) return;
    setIsBusy(true);
    setErrorMessage(null);
    try {
      if (room.mode === 'gold' && room.entryFee > 0) {
        const entryDebit = await services.economy.deductRankedEntryFee(
          `tc_entry:${room.roomId}:r${room.roundNumber}`,
          room.entryFee,
        );
        if (!entryDebit.ok && entryDebit.errorCode !== 'DUPLICATE_REQUEST') {
          setErrorMessage(
            entryDebit.errorMessage ?? `Need ${room.entryFee} Gold to start a Gold table.`,
          );
          return;
        }
      }
      const next = await svc.startRound(room.roomId, player.id);
      setRoom(next);
      await refreshHand(next.roomId);
      trickstersAudio.playSfx('deal');
      triggerTrickstersHaptic('card', prefs.vibrationEnabled);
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
      setPlayTossBurstKey((k) => k + 1);
      await refreshHand(next.roomId);
      const cue = getTrickstersSfxCue('card_play', prefs.sfxVolume);
      if (cue.shouldPlay) {
        setLastSfxLabel('Card snap');
        trickstersAudio.playSfx('play');
      }
      triggerTrickstersHaptic('card', prefs.vibrationEnabled);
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
      setQuestionBurstKey((k) => k + 1);
      if (cue.shouldPlay) {
        setLastSfxLabel(next.revealResult?.questionSucceeded ? 'Bluff caught!' : 'Cards matched!');
        trickstersAudio.playSfx('question');
      }
      triggerTrickstersHaptic('question', prefs.vibrationEnabled);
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
          trickstersAudio.playSfx(exploded ? 'explosion' : 'wire_cut');
        }
        triggerTrickstersHaptic(exploded ? 'explosion' : 'safe_cut', prefs.vibrationEnabled);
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

  const sendTableGift = useCallback(
    async (
      target: TrickstersPlayerSeat,
      giftId: 'egg' | 'flower' | 'bomb_toast',
      costCoins: number,
    ) => {
      if (!svc || !room || !player) return;
      const bal = services.economy.getWallet().balance;
      if (bal < costCoins) {
        setErrorMessage(`Need ${costCoins} Gold to send this action. Watch an ad to earn Gold!`);
        return;
      }
      if (!services.economy.spendGoldAction) {
        setErrorMessage('Gold action service unavailable.');
        return;
      }
      const debit = await services.economy.spendGoldAction(
        `tc_gift:${room.roomId}:${giftId}:${Date.now()}:${player.id}`,
        costCoins,
        'social_gift',
        `${giftId === 'egg' ? 'Egg' : giftId === 'flower' ? 'Rose' : 'Boom'} on ${target.displayName} (-${costCoins} Gold)`,
      );
      if (!debit.ok) {
        setErrorMessage(debit.errorMessage ?? 'Could not send gift right now.');
        return;
      }
      if (giftId === 'egg' || giftId === 'flower') {
        const rx = createTurnReactionEvent(
          giftId === 'egg' ? 'egg' : 'rose',
          { id: player.id, displayName: player.displayName },
          { id: target.id, displayName: target.displayName },
        );
        setActiveTurnReaction({ ...rx, expiresAtMs: Date.now() + TURN_REACTION_TTL_MS });
      }
      try {
        await svc.sendTableGift?.(room.roomId, {
          senderId: player.id,
          senderName: player.displayName,
          targetId: target.id,
          targetName: target.displayName,
          giftId,
          costCoins,
        });
        trickstersAudio.playSfx('button');
        triggerTrickstersHaptic('tap', prefs.vibrationEnabled);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Gift send failed.');
      }
    },
    [player, prefs.vibrationEnabled, room, svc],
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
    rejoinTable,
    leaveTable,
    startTableNow,
    toggleCardSelection,
    playSelectedCards,
    questionPreviousPlayer,
    proceedToFusePenalty,
    cutFuseWire,
    dealNextRound,
    matchAgain,
    questionBurstKey,
    playTossBurstKey,
    lastSfxLabel,
    activeTurnReaction,
    sendBulletComment,
    sendTableGift,
  };
}
