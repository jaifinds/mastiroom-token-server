import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { GD_CONSTANTS, computeGameOverRankings } from '@/domain/guessDrawing';
import {
  canRestoreClearedCanvas,
  shouldFlushStrokeBatch,
  type ClearUndoState,
} from '@/domain/guessDrawingCanvasMath';
import {
  HEARTBEAT_INTERVAL_MS,
  resolveBackgroundPresenceAction,
} from '@/domain/matchPresence';
import { buildPublicCosmeticsFromWallet } from '@/domain/publicCosmetics';
import { guessDrawingAudio } from '@/services/guessDrawing/guessDrawingAudio';
import type { GuessDrawingService } from '@/services/interfaces/GuessDrawingService';
import { services } from '@/services/ServiceContainer';
import {
  clearActiveMatchSession,
  saveActiveMatchSession,
} from '@/services/storage/sessionStorage';
import { triggerTrickstersHaptic } from '@/services/tricksters/trickstersHaptics';
import type { PlayerProfile } from '@/types';
import type {
  DrawingStroke,
  DrawingThicknessKind,
  DrawingToolKind,
  GuessDrawingFeedbackReason,
  GuessDrawingRoomState,
  GuessDrawingWordEntry,
} from '@/types/guessDrawing';

export function useGuessDrawing(
  player: PlayerProfile | null,
  equippedAvatarId: string,
  serviceOverride?: GuessDrawingService | null,
) {
  const svc = serviceOverride ?? services.guessDrawing ?? null;
  const [room, setRoom] = useState<GuessDrawingRoomState | null>(null);
  const [tool, setTool] = useState<DrawingToolKind>('pen');
  const [color, setColor] = useState<string>('#111827');
  const [thickness, setThickness] = useState<DrawingThicknessKind>('medium');
  const [drawerSecretWord, setDrawerSecretWord] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clearedBackup, setClearedBackup] = useState<ClearUndoState | null>(null);
  const [correctBurstKey, setCorrectBurstKey] = useState(0);
  const [correctBurstPoints, setCorrectBurstPoints] = useState(0);
  const [wrongShakeKey, setWrongShakeKey] = useState(0);

  const unsubRef = useRef<(() => void) | null>(null);
  const roomRef = useRef<GuessDrawingRoomState | null>(null);
  const phaseRef = useRef<GuessDrawingRoomState['phase'] | null>(null);
  const leaveRef = useRef<(() => Promise<void>) | null>(null);
  const prevPhaseRef = useRef<GuessDrawingRoomState['phase'] | null>(null);
  const pendingCountRef = useRef(0);
  const lastFlushMsRef = useRef(0);
  const latestStrokesRef = useRef<{ roomId: string; strokes: DrawingStroke[] } | null>(null);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReactionMsRef = useRef(0);
  const lastHintKeyRef = useRef<string | null>(null);
  const lastDeadlineKeyRef = useRef<string | null>(null);
  const awardedGameOverKeyRef = useRef<string | null>(null);

  roomRef.current = room;
  phaseRef.current = room?.phase ?? null;

  const flushPendingStrokes = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const pending = latestStrokesRef.current;
    if (!pending || !svc || pendingCountRef.current <= 0) return;
    pendingCountRef.current = 0;
    lastFlushMsRef.current = Date.now();
    latestStrokesRef.current = null;
    void svc.pushStrokes(pending.roomId, pending.strokes);
  }, [svc]);

  useEffect(() => {
    guessDrawingAudio.setEnabled(soundEnabled);
    return () => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      guessDrawingAudio.dispose();
    };
    // Mount/unmount cleanup only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!clearedBackup) return;
    const remain = Math.max(0, clearedBackup.expiresAtMs - Date.now());
    const t = setTimeout(() => setClearedBackup(null), remain + 20);
    return () => clearTimeout(t);
  }, [clearedBackup]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const attachRoom = useCallback(
    (initial: GuessDrawingRoomState) => {
      unsubRef.current?.();
      setRoom(initial);
      prevPhaseRef.current = initial.phase;
      if (svc) {
        unsubRef.current = svc.subscribeRoom(initial.roomId, (next) => {
          setRoom(next);
          if (!next) {
            setClearedBackup(null);
            setDrawerSecretWord(null);
            setErrorMessage('This drawing room was closed.');
            void clearActiveMatchSession();
            return;
          }
          if (next.phase !== prevPhaseRef.current) {
            if (next.phase === 'round_end') {
              flushPendingStrokes();
              setClearedBackup(null);
              guessDrawingAudio.playSfx('round_end');
              setDrawerSecretWord(null);
            } else if (next.phase === 'game_over') {
              flushPendingStrokes();
              setClearedBackup(null);
              guessDrawingAudio.playSfx('game_over');
              setDrawerSecretWord(null);
              const myId = player?.id;
              if (myId) {
                const awardKey = `gd:${next.roomId}:m:${next.updatedAt}`;
                if (awardedGameOverKeyRef.current !== awardKey) {
                  awardedGameOverKeyRef.current = awardKey;
                  const row = computeGameOverRankings(next).find((r) => r.playerId === myId);
                  if (row && row.xpEarned > 0) {
                    void (async () => {
                      let finalXp = row.xpEarned;
                      if (
                        (services.economy.getWallet().doubleXpMatchesLeft ?? 0) > 0 &&
                        services.economy.consumeDoubleXpBooster
                      ) {
                        const used = await services.economy.consumeDoubleXpBooster();
                        if (used) finalXp = row.xpEarned * 2;
                      }
                      await services.auth.awardXp(
                        awardKey,
                        finalXp,
                        finalXp > row.xpEarned
                          ? `Guess My Drawing finish (#${row.place}, 2x Booster!)`
                          : `Guess My Drawing finish (#${row.place})`,
                      );
                    })();
                  }
                }
              }
            } else if (next.phase === 'lobby' || next.phase === 'choosing_word') {
              setClearedBackup(null);
              setDrawerSecretWord(null);
              lastHintKeyRef.current = null;
              lastDeadlineKeyRef.current = null;
            }
            prevPhaseRef.current = next.phase;
          }
        });
      }
    },
    [flushPendingStrokes, player?.id, svc],
  );

  const joinOrCreateLobby = useCallback(async () => {
    if (!player) {
      setErrorMessage('Sign in first to play Guess My Drawing.');
      return false;
    }
    if (!svc) {
      setErrorMessage('Live Guess My Drawing rooms require Firebase Firestore.');
      return false;
    }
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const joined = await svc.matchOrCreateRoom({
        id: player.id,
        displayName: player.displayName,
        avatarId: equippedAvatarId,
        dpUri: player.dpUri,
        rank: player.rank,
        level: player.level,
        equippedCosmetics: buildPublicCosmeticsFromWallet(services.economy.getWallet()),
      });
      attachRoom(joined);
      return true;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to join room.');
      return false;
    } finally {
      setIsBusy(false);
    }
  }, [attachRoom, equippedAvatarId, player, svc]);

  const joinByCode = useCallback(
    async (code: string) => {
      if (!player || !svc) return { ok: false, error: 'Live rooms unavailable.' };
      setIsBusy(true);
      try {
        const res = await svc.joinRoomByCode(code, {
          id: player.id,
          displayName: player.displayName,
          avatarId: equippedAvatarId,
          dpUri: player.dpUri,
          rank: player.rank,
          level: player.level,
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
    [attachRoom, equippedAvatarId, player, svc],
  );

  const rejoinRoom = useCallback(
    async (roomId: string) => {
      if (!player || !svc) return false;
      setIsBusy(true);
      try {
        const fetched = await svc.fetchRoomForRejoin(roomId);
        if (!fetched || !fetched.players.some((p) => p.id === player.id)) {
          await clearActiveMatchSession();
          setErrorMessage('That drawing room is no longer active.');
          return false;
        }
        attachRoom(fetched);
        await svc.sendHeartbeat(fetched.roomId, player.id);
        if (fetched.phase === 'drawing' && fetched.currentDrawerId === player.id) {
          const secret = await svc.fetchSecretWordForDrawer?.(fetched.roomId, player.id);
          if (secret) setDrawerSecretWord(secret);
        }
        return true;
      } finally {
        setIsBusy(false);
      }
    },
    [attachRoom, player, svc],
  );

  const leaveRoom = useCallback(async () => {
    flushPendingStrokes();
    unsubRef.current?.();
    unsubRef.current = null;
    const curr = roomRef.current;
    if (curr && player && svc) {
      await svc.leaveRoom(curr.roomId, player.id);
    }
    await clearActiveMatchSession();
    setClearedBackup(null);
    setDrawerSecretWord(null);
    setRoom(null);
  }, [flushPendingStrokes, player, svc]);

  useEffect(() => {
    leaveRef.current = leaveRoom;
  }, [leaveRoom]);

  // Persist active match session for Rejoin Popup; clear in lobby / game_over
  const rId = room?.roomId ?? null;
  const rCode = room?.roomCode ?? null;
  const rPhase = room?.phase ?? null;
  const pId = player?.id ?? null;

  useEffect(() => {
    if (!rId || !rCode || !rPhase || !pId) return;
    if (resolveBackgroundPresenceAction('guess_drawing', rPhase) === 'keep_and_rejoin') {
      void saveActiveMatchSession({
        game: 'guess_drawing',
        roomId: rId,
        roomCode: rCode,
        playerId: pId,
        phase: rPhase,
        savedAt: Date.now(),
      });
    } else {
      void clearActiveMatchSession();
    }
  }, [pId, rCode, rId, rPhase]);

  useEffect(() => {
    if (!rId || !pId || !svc) return;
    void svc.sendHeartbeat(rId, pId);
    const hb = setInterval(() => {
      if (AppState.currentState === 'active') void svc.sendHeartbeat(rId, pId);
    }, HEARTBEAT_INTERVAL_MS);

    const sub = AppState.addEventListener('change', (nextState) => {
      const ph = phaseRef.current;
      if (nextState === 'background' && ph) {
        if (resolveBackgroundPresenceAction('guess_drawing', ph) === 'auto_kick') {
          void leaveRef.current?.();
        }
      } else if (nextState === 'active') {
        void svc.sendHeartbeat(rId, pId);
      }
    });
    return () => {
      clearInterval(hb);
      sub.remove();
    };
  }, [pId, rId, svc]);

  // Match countdown clock + progressive hints + host phase advances
  useEffect(() => {
    const deadline = room?.phaseDeadlineMs ?? null;
    const phase = room?.phase ?? null;
    const roomId = room?.roomId ?? null;
    const ownerId = room?.ownerPlayerId ?? null;
    const roundNumber = room?.roundNumber ?? 0;
    const localId = player?.id ?? null;
    if (!deadline || !phase || !roomId) {
      setSecondsLeft(0);
      return;
    }

    const tick = () => {
      const sec = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(sec);
      if (svc && localId && ownerId === localId) {
        if (phase === 'drawing') {
          const revealed = roomRef.current?.revealedHintsCount ?? 0;
          if (sec <= GD_CONSTANTS.hint1ThresholdSec && revealed < 1) {
            const hk = `${roomId}:r${roundNumber}:h1`;
            if (lastHintKeyRef.current !== hk) {
              lastHintKeyRef.current = hk;
              void svc.checkHints(roomId, sec);
              guessDrawingAudio.playSfx('hint');
            }
          } else if (sec <= GD_CONSTANTS.hint2ThresholdSec && revealed < 2) {
            const hk = `${roomId}:r${roundNumber}:h2`;
            if (lastHintKeyRef.current !== hk) {
              lastHintKeyRef.current = hk;
              void svc.checkHints(roomId, sec);
              guessDrawingAudio.playSfx('hint');
            }
          }
          if (sec === 0) {
            const dk = `${roomId}:${phase}:${deadline}`;
            if (lastDeadlineKeyRef.current !== dk) {
              lastDeadlineKeyRef.current = dk;
              void svc.finishRound(roomId);
            }
          }
        } else if (phase === 'choosing_word' && sec === 0) {
          const dk = `${roomId}:${phase}:${deadline}`;
          if (lastDeadlineKeyRef.current !== dk) {
            lastDeadlineKeyRef.current = dk;
            const choices = roomRef.current?.wordChoices ?? [];
            const drawer = roomRef.current?.currentDrawerId;
            if (choices[0] && drawer) void svc.selectWord(roomId, drawer, choices[0]);
          }
        } else if (phase === 'round_end' && sec === 0) {
          const dk = `${roomId}:${phase}:${deadline}`;
          if (lastDeadlineKeyRef.current !== dk) {
            lastDeadlineKeyRef.current = dk;
            void svc.advanceRound(roomId);
          }
        }
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [player?.id, room?.ownerPlayerId, room?.phase, room?.phaseDeadlineMs, room?.roomId, room?.roundNumber, svc]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      guessDrawingAudio.setEnabled(next);
      return next;
    });
  }, []);

  const handleToggleReady = useCallback(async () => {
    if (!room || !player || !svc) return;
    guessDrawingAudio.playSfx('click');
    const next = await svc.toggleReady(room.roomId, player.id);
    setRoom(next);
  }, [player, room, svc]);

  const handleToggleSpectate = useCallback(async () => {
    if (!room || !player || !svc) return;
    if (
      (room.phase === 'choosing_word' || room.phase === 'drawing') &&
      room.currentDrawerId === player.id
    ) {
      setToast('Finish your drawing turn before spectating.');
      return;
    }
    guessDrawingAudio.playSfx('click');
    const next = await svc.toggleSpectate(room.roomId, player.id);
    setRoom(next);
  }, [player, room, svc]);

  const handleRefreshWords = useCallback(async () => {
    if (!room || !svc) return;
    guessDrawingAudio.playSfx('click');
    const next = await svc.refreshWordChoices(room.roomId);
    setRoom(next);
  }, [room, svc]);

  const handleSelectWord = useCallback(
    async (entry: GuessDrawingWordEntry) => {
      if (!room || !player || !svc) return;
      guessDrawingAudio.playSfx('click');
      setDrawerSecretWord(entry.word);
      try {
        const next = await svc.selectWord(room.roomId, player.id, entry);
        setRoom(next);
      } catch (err) {
        setDrawerSecretWord(null);
        setErrorMessage(err instanceof Error ? err.message : 'Unable to start drawing round.');
      }
    },
    [player, room, svc],
  );

  const handleStrokeComplete = useCallback(
    (stroke: DrawingStroke) => {
      const curr = roomRef.current;
      if (!curr || !svc) return;
      setClearedBackup(null);
      const nextStrokes = [...curr.strokes, stroke].slice(-GD_CONSTANTS.canvasMaxStrokes);
      const updated = { ...curr, strokes: nextStrokes };
      roomRef.current = updated;
      setRoom(updated);

      const now = Date.now();
      pendingCountRef.current += 1;
      latestStrokesRef.current = { roomId: curr.roomId, strokes: nextStrokes };

      if (shouldFlushStrokeBatch(lastFlushMsRef.current, now, pendingCountRef.current)) {
        flushPendingStrokes();
      } else if (!flushTimerRef.current) {
        const delay = Math.max(40, 260 - (now - lastFlushMsRef.current));
        flushTimerRef.current = setTimeout(() => {
          flushPendingStrokes();
        }, delay);
      }
    },
    [flushPendingStrokes, svc],
  );

  const handleUndo = useCallback(() => {
    const curr = roomRef.current;
    if (!curr || !svc || curr.strokes.length === 0) return;
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    pendingCountRef.current = 0;
    latestStrokesRef.current = null;
    guessDrawingAudio.playSfx('click');
    const nextStrokes = curr.strokes.slice(0, -1);
    const updated = { ...curr, strokes: nextStrokes };
    roomRef.current = updated;
    setRoom(updated);
    lastFlushMsRef.current = Date.now();
    void svc.pushStrokes(curr.roomId, nextStrokes);
  }, [svc]);

  const handleClearCanvas = useCallback(() => {
    const curr = roomRef.current;
    if (!curr || !svc || curr.strokes.length === 0) return;
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    pendingCountRef.current = 0;
    latestStrokesRef.current = null;
    setClearedBackup({
      strokes: [...curr.strokes],
      expiresAtMs: Date.now() + 5000,
    });
    guessDrawingAudio.playSfx('click');
    const updated = { ...curr, strokes: [] };
    roomRef.current = updated;
    setRoom(updated);
    lastFlushMsRef.current = Date.now();
    void svc.pushStrokes(curr.roomId, []);
  }, [svc]);

  const handleUndoClear = useCallback(() => {
    const curr = roomRef.current;
    if (!curr || !svc || !canRestoreClearedCanvas(clearedBackup, Date.now())) {
      setClearedBackup(null);
      return;
    }
    const restored = clearedBackup!.strokes.slice(-GD_CONSTANTS.canvasMaxStrokes);
    setClearedBackup(null);
    guessDrawingAudio.playSfx('click');
    const updated = { ...curr, strokes: restored };
    roomRef.current = updated;
    setRoom(updated);
    lastFlushMsRef.current = Date.now();
    void svc.pushStrokes(curr.roomId, restored);
    setToast('Drawing restored!');
  }, [clearedBackup, svc]);

  const handleSendReaction = useCallback(
    async (emoji: string) => {
      if (!room || !player || !svc?.sendReaction) return;
      const now = Date.now();
      if (now - lastReactionMsRef.current < 1200) return;
      lastReactionMsRef.current = now;
      guessDrawingAudio.playSfx('click');
      await svc.sendReaction(room.roomId, player.id, emoji);
    },
    [player, room, svc],
  );

  const handleSubmitGuess = useCallback(
    async (text: string) => {
      if (!room || !player || !svc || !text.trim()) return;
      const res = await svc.submitGuess(room.roomId, player.id, text);
      if (res.outcome === 'blocked_drawer_leak') {
        setWrongShakeKey((k) => k + 1);
        setToast('Cannot type the secret word while drawing!');
        return;
      }
      if (res.outcome === 'already_guessed') {
        setToast('You already guessed it!');
        return;
      }
      if (res.outcome === 'correct') {
        guessDrawingAudio.playSfx('correct');
        triggerTrickstersHaptic('safe_cut', true);
        setCorrectBurstPoints(res.pointsEarned);
        setCorrectBurstKey((k) => k + 1);
        setToast(`Correct! +${res.pointsEarned} points`);
      } else if (res.outcome === 'wrong') {
        guessDrawingAudio.playSfx('wrong');
        setWrongShakeKey((k) => k + 1);
      }
      setRoom(res.room);
    },
    [player, room, svc],
  );

  const handleLikeDrawing = useCallback(async () => {
    if (!room || !player || !svc) return;
    guessDrawingAudio.playSfx('click');
    await svc.likeRoundDrawing(room.roomId, player.id);
    setToast('Liked this drawing!');
  }, [player, room, svc]);

  const handleSendGift = useCallback(
    async (coins: number) => {
      if (!room || !player || !svc || room.phase !== 'round_end' || !room.roundSummary) return;
      const bal = services.economy.getWallet().balance;
      if (bal < coins) {
        setToast(`Need ${coins} Gold to gift.`);
        return;
      }
      if (!services.economy.spendGoldAction) {
        setToast('Gold gift service unavailable.');
        return;
      }
      const debit = await services.economy.spendGoldAction(
        `gd_gift:${room.roomId}:r${room.roundNumber}:${Date.now()}`,
        coins,
        'social_gift',
        `Drawing gift in ${room.roomCode} (-${coins} Gold)`,
      );
      if (!debit.ok) {
        setToast(debit.errorMessage ?? 'Gift failed.');
        return;
      }
      guessDrawingAudio.playSfx('correct');
      await svc.sendRoundGift(room.roomId, player.id, player.displayName, coins);
      setToast(`Sent ${coins} Gold gift!`);
    },
    [player, room, svc],
  );

  const handleSubmitFeedback = useCallback(
    async (reasons: GuessDrawingFeedbackReason[]) => {
      if (!room || !player || !svc || reasons.length === 0) return;
      await svc.submitWordFeedback(
        room.roomId,
        player.id,
        room.roundSummary?.word ?? room.revealedWord ?? 'Unknown',
        reasons,
      );
      guessDrawingAudio.playSfx('click');
      setToast('Submission successful!');
    },
    [player, room, svc],
  );

  const handleReturnToLobby = useCallback(async () => {
    if (!room || !svc) return;
    flushPendingStrokes();
    guessDrawingAudio.playSfx('click');
    setClearedBackup(null);
    setDrawerSecretWord(null);
    const next = await svc.returnToLobby(room.roomId);
    setRoom(next);
  }, [flushPendingStrokes, room, svc]);

  const localPlayer = room?.players.find((p) => p.id === player?.id) ?? null;

  return {
    room,
    localPlayer,
    isDrawer: Boolean(room && player && room.currentDrawerId === player.id),
    drawerSecretWord,
    canUndoClear: canRestoreClearedCanvas(clearedBackup, Date.now()),
    correctBurstKey,
    correctBurstPoints,
    wrongShakeKey,
    tool,
    setTool,
    color,
    setColor,
    thickness,
    setThickness,
    soundEnabled,
    toggleSound,
    secondsLeft,
    isBusy,
    toast,
    clearToast: () => setToast(null),
    errorMessage,
    clearError: () => setErrorMessage(null),
    joinOrCreateLobby,
    joinByCode,
    rejoinRoom,
    leaveRoom,
    handleToggleReady,
    handleToggleSpectate,
    handleRefreshWords,
    handleSelectWord,
    handleStrokeComplete,
    handleUndo,
    handleClearCanvas,
    handleUndoClear,
    handleSubmitGuess,
    handleSendReaction,
    handleLikeDrawing,
    handleSendGift,
    handleSubmitFeedback,
    handleReturnToLobby,
  };
}
