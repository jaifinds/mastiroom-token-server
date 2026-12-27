import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { ECONOMY_CONFIG, GAME_ROOM_CONFIG, GAME_TIMERS, STAKES_CONFIG } from '@/constants';
import { buildPublicCosmeticsFromWallet, computeAgeFromDob } from '@/domain';
import {
  HEARTBEAT_INTERVAL_MS,
  resolveBackgroundPresenceAction,
} from '@/domain/matchPresence';
import { selectBestJoinableRooms } from '@/domain/matchmaking';
import { isActiveMidGamePhase, shouldReconnectVoiceOnResume } from '@/domain/voiceRecovery';
import {
  RATE_LIMIT_POLICIES,
  checkChatLeaksSecretWord,
  rateLimiter,
  runDeviceIntegrityCheck,
  sanitizeChatMessage,
} from '@/security';
import { services } from '@/services/ServiceContainer';
import {
  clearActiveMatchSession,
  saveActiveMatchSession,
} from '@/services/storage/sessionStorage';
import type {
  ActiveRoomSummary,
  CategoryId,
  HonorAnnouncement,
  MicPermissionState,
  PlayerProfile,
  PrivatePlayerState,
  RoomMode,
  RoomPublicState,
  StakeTier,
  VoiceRoomState,
} from '@/types';

export interface LevelUpFeedback {
  previousLevel: number;
  newLevel: number;
  xpAwarded: number;
}

export interface InsufficientCoinsPrompt {
  requiredCoins: number;
  currentBalance: number;
  label: string;
}

export function useGameController(
  player: PlayerProfile | null,
  equippedAvatarId: string,
  equippedBadgeId: string,
  onRoundCompleted?: (won: boolean) => void,
) {
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [privateState, setPrivateState] = useState<PrivatePlayerState | null>(null);
  const [voice, setVoice] = useState<VoiceRoomState>(() => services.voice.getState());
  const [honorToast, setHonorToast] = useState<HonorAnnouncement | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | null>(null);
  const [selectedVoteTargetId, setSelectedVoteTargetId] = useState<string | null>(null);
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>(() =>
    services.room.listActiveRooms(),
  );
  const [levelUpFeedback, setLevelUpFeedback] = useState<LevelUpFeedback | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isInterstitialShowing, setIsInterstitialShowing] = useState(false);
  const [autoStartCountdown, setAutoStartCountdown] = useState<number | null>(null);
  const [isVoiceReconnecting, setIsVoiceReconnecting] = useState(false);
  const [insufficientCoinsPrompt, setInsufficientCoinsPrompt] =
    useState<InsufficientCoinsPrompt | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const activeRoomIdRef = useRef<string | null>(null);
  const roomRef = useRef<RoomPublicState | null>(null);
  const playerRef = useRef<PlayerProfile | null>(player);
  const leaveRoomRef = useRef<((opts?: { applyExitPenalty?: boolean }) => Promise<void>) | null>(
    null,
  );
  const appStateRef = useRef(AppState.currentState);
  const voiceReconnectInFlightRef = useRef(false);
  const phaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);
  const autoStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoStartTickRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const honorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unsubRoomRef = useRef<(() => void) | null>(null);
  const unsubHonorRef = useRef<(() => void) | null>(null);
  const rewardedRoundsRef = useRef<Set<string>>(new Set());

  const clearAutoStartTimers = useCallback(() => {
    if (autoStartTimerRef.current) {
      clearTimeout(autoStartTimerRef.current);
      autoStartTimerRef.current = null;
    }
    if (autoStartTickRef.current) {
      clearTimeout(autoStartTickRef.current);
      autoStartTickRef.current = null;
    }
  }, []);

  const clearPhaseTimer = useCallback(() => {
    if (phaseTimerRef.current) {
      clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
  }, []);

  const clearHonorTimer = useCallback(() => {
    if (honorTimerRef.current) {
      clearTimeout(honorTimerRef.current);
      honorTimerRef.current = null;
    }
  }, []);

  const refreshActiveRooms = useCallback(() => {
    setActiveRooms(services.room.listActiveRooms());
    if (services.room.refreshActiveRooms) {
      void services.room.refreshActiveRooms().then((fresh) => {
        if (mountedRef.current) {
          setActiveRooms(fresh);
        }
      });
    }
  }, []);

  const awardRoundRewards = useCallback(
    async (roomId: string, roundNumber: number, coinReward: number, xpEarned: number, won: boolean) => {
      const rewardKey = `${roomId}:r${roundNumber}`;
      if (rewardedRoundsRef.current.has(rewardKey)) return;
      rewardedRoundsRef.current.add(rewardKey);

      if (coinReward > 0) {
        const rewardRes = await services.economy.creditMatchReward(
          rewardKey,
          coinReward,
          `Round ${roundNumber} reward (${won ? 'Win' : 'Played'})`,
        );
        if (!rewardRes.ok && rewardRes.errorCode !== 'DUPLICATE_REQUEST' && mountedRef.current) {
          setErrorMessage(rewardRes.errorMessage ?? 'Could not save match reward coins.');
        }
      }

      if (xpEarned > 0) {
        let finalXp = xpEarned;
        if (
          (services.economy.getWallet().doubleXpMatchesLeft ?? 0) > 0 &&
          services.economy.consumeDoubleXpBooster
        ) {
          const consumed = await services.economy.consumeDoubleXpBooster();
          if (consumed) finalXp = xpEarned * 2;
        }
        const xpRes = await services.auth.awardXp(
          rewardKey,
          finalXp,
          finalXp > xpEarned ? `Round ${roundNumber} EXP (2x Booster!)` : `Round ${roundNumber} EXP`,
        );
        if (mountedRef.current && xpRes.ok && xpRes.leveledUp) {
          setLevelUpFeedback({
            previousLevel: xpRes.previousLevel,
            newLevel: xpRes.newLevel,
            xpAwarded: xpRes.xpAwarded,
          });
        }
      }

      onRoundCompleted?.(won);
    },
    [onRoundCompleted],
  );

  useEffect(() => {
    mountedRef.current = true;
    const unsubVoice = services.voice.subscribe((nextVoice) => {
      if (!mountedRef.current) return;
      setVoice(nextVoice);
      if (nextVoice.connectionState === 'connected') {
        setIsVoiceReconnecting(false);
      }
      if (activeRoomIdRef.current) {
        services.room.setSpeakingPlayers(activeRoomIdRef.current, nextVoice.speakingPlayerIds);
      }
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      const activeRoom = roomRef.current;
      const activePlayer = playerRef.current;

      // LOBBY / pre-match / post-match -> immediate auto-kick on background so no ghosts stick.
      // Active match -> keep seat & session alive, reconnect LiveKit gently on return (~0.1s).
      if (nextState === 'background' && activeRoom && activePlayer) {
        if (resolveBackgroundPresenceAction('spy', activeRoom.phase) === 'auto_kick') {
          void leaveRoomRef.current?.({ applyExitPenalty: false });
        }
        return;
      }

      if (prev !== 'active' && nextState === 'active' && activeRoom && activePlayer) {
        void services.room.sendHeartbeat?.(activeRoom.roomId, activePlayer.id);
        if (
          !voiceReconnectInFlightRef.current &&
          shouldReconnectVoiceOnResume(services.voice.getState().connectionState, true)
        ) {
          voiceReconnectInFlightRef.current = true;
          setIsVoiceReconnecting(true);
          void services.voice
            .connect(
              activeRoom.roomCode,
              activePlayer.id,
              activeRoom.players.map((p) => p.id),
            )
            .finally(() => {
              voiceReconnectInFlightRef.current = false;
              if (mountedRef.current) setIsVoiceReconnecting(false);
            });
        }
      }
    });

    return () => {
      mountedRef.current = false;
      clearPhaseTimer();
      clearAutoStartTimers();
      clearHonorTimer();
      unsubVoice();
      appSub.remove();
      unsubRoomRef.current?.();
      unsubHonorRef.current?.();
    };
  }, [clearAutoStartTimers, clearHonorTimer, clearPhaseTimer]);

  // Persist active match session for Rejoin Popup; clear in LOBBY/RESULTS
  const roomIdForPresence = room?.roomId ?? null;
  const roomCodeForPresence = room?.roomCode ?? null;
  const roomPhaseForPresence = room?.phase ?? null;
  const playerIdForPresence = player?.id ?? null;

  useEffect(() => {
    if (!roomIdForPresence || !roomCodeForPresence || !roomPhaseForPresence || !playerIdForPresence) {
      return;
    }
    const action = resolveBackgroundPresenceAction('spy', roomPhaseForPresence);
    if (action === 'keep_and_rejoin') {
      void saveActiveMatchSession({
        game: 'spy',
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

  // Send affordable 10s heartbeat strictly keyed on roomId/playerId (never on full `room` snapshot!)
  useEffect(() => {
    if (!roomIdForPresence || !playerIdForPresence) return;
    void services.room.sendHeartbeat?.(roomIdForPresence, playerIdForPresence);
    const hb = setInterval(() => {
      if (AppState.currentState === 'active') {
        void services.room.sendHeartbeat?.(roomIdForPresence, playerIdForPresence);
      }
    }, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(hb);
  }, [playerIdForPresence, roomIdForPresence]);

  // Sync updated profile (name, DP, badge, level, safe equipped cosmetics) into active room immediately
  const profileId = player?.id ?? null;
  const profileName = player?.displayName ?? null;
  const profileDp = player?.dpUri ?? null;
  const profileLevel = player?.level ?? 1;

  useEffect(() => {
    if (!profileId || !profileName || !activeRoomIdRef.current) return;
    services.room.updatePlayerProfileInRoom(activeRoomIdRef.current, profileId, {
      displayName: profileName,
      avatarId: equippedAvatarId,
      dpUri: profileDp,
      badgeId: equippedBadgeId,
      level: profileLevel,
      equippedCosmetics: buildPublicCosmeticsFromWallet(services.economy.getWallet()),
    });
  }, [equippedAvatarId, equippedBadgeId, profileDp, profileId, profileLevel, profileName]);

  const attachRoomSubscriptions = useCallback(
    (roomId: string) => {
      unsubRoomRef.current?.();
      unsubHonorRef.current?.();
      activeRoomIdRef.current = roomId;

      unsubRoomRef.current = services.room.subscribe(roomId, (nextState) => {
        if (!mountedRef.current) return;
        setRoom(nextState);
        services.voice.setActiveRoundPhase(
          nextState.phase === 'DISCUSSION' || nextState.phase === 'PLAYER_VOTE',
        );
      });

      unsubHonorRef.current = services.room.subscribeHonorEntries(roomId, (announcement) => {
        if (!mountedRef.current) return;
        setHonorToast(announcement);
        clearHonorTimer();
        honorTimerRef.current = setTimeout(() => {
          if (mountedRef.current) {
            setHonorToast(null);
          }
        }, 3400);
      });
    },
    [clearHonorTimer],
  );

  // Auto-start from LOBBY after a crisp 1.5s countdown once all 3–6 players press Ready
  const roomIdForAuto = room?.roomId ?? null;
  const roomPhaseForAuto = room?.phase ?? null;
  const allReadyForAuto = Boolean(
    room &&
      room.phase === 'LOBBY' &&
      room.players.length >= GAME_ROOM_CONFIG.minPlayers &&
      room.players.every((p) => p.isReady),
  );

  useEffect(() => {
    clearAutoStartTimers();
    if (!roomIdForAuto || roomPhaseForAuto !== 'LOBBY' || !allReadyForAuto) {
      setAutoStartCountdown(null);
      return;
    }

    setAutoStartCountdown(2);
    autoStartTickRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setAutoStartCountdown(1);
      }
    }, Math.round(GAME_TIMERS.lobbyAutoStartMs * 0.55));

    autoStartTimerRef.current = setTimeout(async () => {
      if (!mountedRef.current || activeRoomIdRef.current !== roomIdForAuto) return;
      setAutoStartCountdown(null);
      try {
        setSelectedCategory(null);
        setSelectedVoteTargetId(null);
        setPrivateState(null);
        setLevelUpFeedback(null);
        await services.engine.startCategoryVote(roomIdForAuto);
      } catch (err) {
        if (mountedRef.current) {
          setErrorMessage(err instanceof Error ? err.message : 'Auto-start failed.');
        }
      }
    }, GAME_TIMERS.lobbyAutoStartMs);

    return () => {
      clearAutoStartTimers();
    };
  }, [allReadyForAuto, clearAutoStartTimers, roomIdForAuto, roomPhaseForAuto]);

  // Authoritative phase & per-turn countdown timer (keyed on primitives so chat/mute updates never reset timers)
  const timerRoomId = room?.roomId ?? null;
  const timerPhase = room?.phase ?? null;
  const timerDeadlineMs = room?.phaseDeadlineMs ?? null;
  const timerPlayerId = player?.id ?? null;

  useEffect(() => {
    clearPhaseTimer();
    if (!timerRoomId || !timerPlayerId || !timerPhase || !timerDeadlineMs) return;

    const remainingMs = Math.max(0, timerDeadlineMs - Date.now());

    phaseTimerRef.current = setTimeout(async () => {
      if (!mountedRef.current || activeRoomIdRef.current !== timerRoomId) return;
      try {
        if (timerPhase === 'CATEGORY_VOTE') {
          await services.engine.finalizeCategoryVote(timerRoomId);
          const priv = services.engine.getPrivateState(timerRoomId, timerPlayerId);
          if (mountedRef.current) {
            setPrivateState(priv);
          }
        } else if (timerPhase === 'WORD_REVEAL') {
          await services.engine.beginDiscussion(timerRoomId);
        } else if (timerPhase === 'DISCUSSION') {
          await services.engine.advanceSpeakerTurn(timerRoomId, undefined, { fromTimer: true });
        } else if (timerPhase === 'PLAYER_VOTE') {
          const { results } = await services.engine.finalizePlayerVote(timerRoomId, timerPlayerId);
          await awardRoundRewards(
            timerRoomId,
            results.roundNumber,
            results.localPlayerReward,
            results.localPlayerXpEarned,
            results.localPlayerWon,
          );
        }
      } catch (err) {
        if (mountedRef.current) {
          setErrorMessage(err instanceof Error ? err.message : 'Phase transition error.');
        }
      }
    }, remainingMs);

    return () => {
      clearPhaseTimer();
    };
  }, [awardRoundRewards, clearPhaseTimer, timerDeadlineMs, timerPhase, timerPlayerId, timerRoomId]);

  const enterRoom = useCallback(
    async (options: {
      mode: RoomMode;
      stake?: StakeTier;
      isWordlessSpy?: boolean;
      isPrivate: boolean;
      customCode?: string;
      targetPlayerCount?: number;
    }): Promise<boolean> => {
      if (!player || isJoining) return false;
      setIsJoining(true);
      setErrorMessage(null);
      setSelectedCategory(null);
      setSelectedVoteTargetId(null);
      setPrivateState(null);
      setLevelUpFeedback(null);

      try {
        const roomRl = rateLimiter.check(`room_create:${player.id}`, RATE_LIMIT_POLICIES.roomCreate);
        if (!roomRl.allowed) {
          setErrorMessage(`Please wait ${Math.ceil(roomRl.retryAfterMs / 1000)}s before creating another room.`);
          return false;
        }

        const stakeTier: StakeTier =
          options.stake ?? (options.mode === 'ranked' ? 'ranked' : 'classic');
        const entryFee =
          options.mode === 'custom' && !options.stake
            ? 0
            : stakeTier === 'ranked'
              ? STAKES_CONFIG.ranked.entryFee
              : STAKES_CONFIG.classic.entryFee;

        // Device integrity check before Ranked entry (safe Expo Go fallback)
        if (stakeTier === 'ranked') {
          const integrity = await runDeviceIntegrityCheck({ strict: true });
          if (!integrity.allowed) {
            setErrorMessage(integrity.message);
            return false;
          }
        }

        if (entryFee > 0 && services.economy.getWallet().balance < entryFee) {
          const bal = services.economy.getWallet().balance;
          const label = stakeTier === 'ranked' ? 'Ranked Match' : 'Classic Match';
          setInsufficientCoinsPrompt({ requiredCoins: entryFee, currentBalance: bal, label });
          setErrorMessage(
            `You need ${entryFee} coins for ${stakeTier === 'ranked' ? 'Ranked' : 'Classic'}. Watch an ad to earn coins!`,
          );
          return false;
        }

        const hostPayload = {
          id: player.id,
          playerTag: player.playerTag,
          displayName: player.displayName,
          avatarId: equippedAvatarId,
          dpUri: player.dpUri,
          badgeId: equippedBadgeId,
          rank: player.rank,
          level: player.level,
          age: computeAgeFromDob(player.dob),
          gender: player.gender === 'custom' ? player.customGender : player.gender,
          equippedCosmetics: buildPublicCosmeticsFromWallet(services.economy.getWallet()),
        };
        const resolvedMode: RoomMode = stakeTier === 'ranked' ? 'ranked' : options.mode;
        const isWordless = Boolean(options.isWordlessSpy);

        // Smart matchmaking: fill existing fullest LOBBY rooms first before creating a new one.
        let targetRoom: RoomPublicState | null = null;
        if (options.mode !== 'custom' && !options.isPrivate) {
          const liveRooms = services.room.refreshActiveRooms
            ? await services.room.refreshActiveRooms()
            : services.room.listActiveRooms();
          const candidates = selectBestJoinableRooms(liveRooms, {
            mode: resolvedMode,
            isWordlessSpy: isWordless,
            entryFee,
          });
          for (const candidate of candidates) {
            const joinRes = await services.room.joinRoomByCode(candidate.roomCode, hostPayload);
            if (joinRes.ok) {
              targetRoom = joinRes.state;
              break;
            }
          }
        }

        if (!targetRoom) {
          targetRoom = await services.room.createRoom({
            mode: resolvedMode,
            stake: stakeTier,
            isWordlessSpy: isWordless,
            isPrivate: options.isPrivate,
            customCode: options.customCode,
            entryFee,
            targetPlayerCount: options.targetPlayerCount ?? GAME_ROOM_CONFIG.maxPlayers,
            host: hostPayload,
          });
        }

        if (entryFee > 0) {
          const feeRes = await services.economy.deductRankedEntryFee(
            `${targetRoom.roomId}:${player.id}`,
            entryFee,
          );
          if (!feeRes.ok) {
            await services.room.leaveRoom(targetRoom.roomId, player.id);
            setErrorMessage(feeRes.errorMessage ?? 'Not enough coins for this stake.');
            return false;
          }
        }

        attachRoomSubscriptions(targetRoom.roomId);
        refreshActiveRooms();
        try {
          await services.voice.connect(
            targetRoom.roomCode,
            player.id,
            targetRoom.players.map((p) => p.id),
          );
        } catch (voiceErr) {
          if (mountedRef.current) {
            setErrorMessage(
              voiceErr instanceof Error
                ? `Joined room, but voice failed: ${voiceErr.message}`
                : 'Joined room, but voice connection failed. Tap mic to retry.',
            );
          }
        }
        return true;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to enter room.');
        return false;
      } finally {
        if (mountedRef.current) {
          setIsJoining(false);
        }
      }
    },
    [attachRoomSubscriptions, equippedAvatarId, equippedBadgeId, isJoining, player, refreshActiveRooms],
  );

  const joinByCode = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      if (!player) return { ok: false, error: 'Sign in first.' };
      setIsJoining(true);
      setErrorMessage(null);
      setLevelUpFeedback(null);
      try {
        const result = await services.room.joinRoomByCode(code, {
          id: player.id,
          playerTag: player.playerTag,
          displayName: player.displayName,
          avatarId: equippedAvatarId,
          dpUri: player.dpUri,
          badgeId: equippedBadgeId,
          rank: player.rank,
          level: player.level,
          age: computeAgeFromDob(player.dob),
          gender: player.gender === 'custom' ? player.customGender : player.gender,
          equippedCosmetics: buildPublicCosmeticsFromWallet(services.economy.getWallet()),
        });
        if (!result.ok) {
          return { ok: false, error: result.error };
        }
        // Charge the room's entry fee on join-by-code too (closes free-Ranked-entry exploit)
        const joinFee = result.state.entryFee > 0 ? result.state.entryFee : 0;
        if (joinFee > 0) {
          const bal = services.economy.getWallet().balance;
          if (bal < joinFee) {
            await services.room.leaveRoom(result.state.roomId, player.id);
            const msg = `You need ${joinFee} coins to join room ${result.state.roomCode}. Watch an ad to earn coins!`;
            setInsufficientCoinsPrompt({
              requiredCoins: joinFee,
              currentBalance: bal,
              label: `Room ${result.state.roomCode}`,
            });
            setErrorMessage(msg);
            return { ok: false, error: msg };
          }
          const feeRes = await services.economy.deductRankedEntryFee(
            `${result.state.roomId}:join:${player.id}`,
            joinFee,
          );
          if (!feeRes.ok) {
            await services.room.leaveRoom(result.state.roomId, player.id);
            const msg = feeRes.errorMessage ?? `Need ${joinFee} coins to join.`;
            setErrorMessage(msg);
            return { ok: false, error: msg };
          }
        }
        attachRoomSubscriptions(result.state.roomId);
        refreshActiveRooms();
        try {
          await services.voice.connect(
            result.state.roomCode,
            player.id,
            result.state.players.map((p) => p.id),
          );
        } catch (voiceErr) {
          if (mountedRef.current) {
            setErrorMessage(
              voiceErr instanceof Error
                ? `Joined room, but voice failed: ${voiceErr.message}`
                : 'Joined room, but voice connection failed. Tap mic to retry.',
            );
          }
        }
        return { ok: true };
      } finally {
        if (mountedRef.current) {
          setIsJoining(false);
        }
      }
    },
    [attachRoomSubscriptions, equippedAvatarId, equippedBadgeId, player, refreshActiveRooms],
  );

  const leaveRoom = useCallback(
    async (options?: { applyExitPenalty?: boolean }) => {
      clearPhaseTimer();
      clearAutoStartTimers();
      clearHonorTimer();
      const roomId = activeRoomIdRef.current;
      if (roomId && player) {
        const activeRoom = services.room.getRoomState(roomId);
        const isMidGame = activeRoom !== null && isActiveMidGamePhase(activeRoom.phase);
        if (options?.applyExitPenalty && isMidGame) {
          const penaltyRes = await services.economy.deductEarlyExitPenalty(
            activeRoom.roomId,
            activeRoom.roundNumber,
            ECONOMY_CONFIG.earlyExitPenaltyCoins,
          );
          if (
            !penaltyRes.ok &&
            penaltyRes.errorCode !== 'DUPLICATE_REQUEST' &&
            mountedRef.current
          ) {
            setErrorMessage(penaltyRes.errorMessage ?? 'Could not record exit penalty.');
          }
        }
        await services.room.leaveRoom(roomId, player.id);
        services.engine.clearRoomSecrets(roomId);
      }
      await services.voice.disconnect();
      unsubRoomRef.current?.();
      unsubHonorRef.current?.();
      unsubRoomRef.current = null;
      unsubHonorRef.current = null;
      activeRoomIdRef.current = null;
      void clearActiveMatchSession();
      setRoom(null);
      setPrivateState(null);
      setHonorToast(null);
      setSelectedCategory(null);
      setSelectedVoteTargetId(null);
      setAutoStartCountdown(null);
      setLevelUpFeedback(null);
      setErrorMessage(null);
      refreshActiveRooms();
    },
    [clearAutoStartTimers, clearHonorTimer, clearPhaseTimer, player, refreshActiveRooms],
  );

  useEffect(() => {
    leaveRoomRef.current = leaveRoom;
  }, [leaveRoom]);

  const rejoinActiveRoom = useCallback(
    async (roomId: string): Promise<boolean> => {
      if (!player) return false;
      setIsJoining(true);
      setErrorMessage(null);
      try {
        const fetched = await services.room.fetchRoomForRejoin?.(roomId);
        if (!fetched || !fetched.players.some((p) => p.id === player.id)) {
          await clearActiveMatchSession();
          setErrorMessage('That match is no longer active.');
          return false;
        }
        setRoom(fetched);
        attachRoomSubscriptions(fetched.roomId);
        void services.room.sendHeartbeat?.(fetched.roomId, player.id);
        const priv = services.engine.getPrivateState(fetched.roomId, player.id);
        if (priv) setPrivateState(priv);
        await services.voice.connect(
          fetched.roomCode,
          player.id,
          fetched.players.map((p) => p.id),
        );
        return true;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Could not rejoin match.');
        return false;
      } finally {
        if (mountedRef.current) setIsJoining(false);
      }
    },
    [attachRoomSubscriptions, player],
  );

  const toggleReadyAndMaybeStart = useCallback(async () => {
    if (!room || !player || isTransitioning || room.phase !== 'LOBBY') return;
    setIsTransitioning(true);
    setErrorMessage(null);
    try {
      const local = room.players.find((p) => p.id === player.id);
      const nextReady = !(local?.isReady ?? false);
      await services.room.setPlayerReady(room.roomId, player.id, nextReady);
      // Auto-start triggers automatically via effect after 1.5s once all 3–6 players are Ready.
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update ready state.');
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [isTransitioning, player, room]);

  const voteCategory = useCallback(
    async (categoryId: CategoryId) => {
      if (!room || !player || room.phase !== 'CATEGORY_VOTE' || selectedCategory) return;
      setSelectedCategory(categoryId);
      try {
        const nextRoom = await services.engine.castCategoryVote(room.roomId, player.id, categoryId);
        // When everyone has voted before the 6s max timer, engine immediately finalizes to WORD_REVEAL.
        if (nextRoom.phase === 'WORD_REVEAL') {
          const priv = services.engine.getPrivateState(room.roomId, player.id);
          if (mountedRef.current) {
            setPrivateState(priv);
          }
        }
      } catch (err) {
        setSelectedCategory(null);
        setErrorMessage(err instanceof Error ? err.message : 'Category vote rejected.');
      }
    },
    [player, room, selectedCategory],
  );

  const skipWordReveal = useCallback(async () => {
    if (!room || room.phase !== 'WORD_REVEAL' || isTransitioning) return;
    setIsTransitioning(true);
    try {
      await services.engine.beginDiscussion(room.roomId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start discussion.');
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [isTransitioning, room]);

  const doneSpeakingNextTurn = useCallback(async () => {
    if (!room || !player || room.phase !== 'DISCUSSION' || isTransitioning) return;
    if (room.turnState?.activeSpeakerPlayerId !== player.id) {
      setErrorMessage('Only the active speaker can end this turn.');
      return;
    }
    setIsTransitioning(true);
    setErrorMessage(null);
    try {
      await services.engine.advanceSpeakerTurn(room.roomId, player.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Cannot advance turn.');
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [isTransitioning, player, room]);

  const skipToVotePhase = useCallback(async () => {
    if (!room || room.phase !== 'DISCUSSION' || isTransitioning) return;
    setIsTransitioning(true);
    try {
      await services.engine.beginPlayerVote(room.roomId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Cannot skip to vote.');
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [isTransitioning, room]);

  const selectVoteTarget = useCallback(
    (targetId: string) => {
      if (!room || !player || room.phase !== 'PLAYER_VOTE') return;
      const local = room.players.find((p) => p.id === player.id);
      if (local?.hasVotedPlayer || targetId === player.id) return;
      setSelectedVoteTargetId((prev) => (prev === targetId ? null : targetId));
    },
    [player, room],
  );

  const confirmPlayerVote = useCallback(async () => {
    if (!room || !player || !selectedVoteTargetId || room.phase !== 'PLAYER_VOTE' || isTransitioning) {
      return;
    }
    setIsTransitioning(true);
    setErrorMessage(null);
    try {
      await services.engine.castPlayerVote(room.roomId, player.id, selectedVoteTargetId);
      const { results } = await services.engine.finalizePlayerVote(room.roomId, player.id);
      await awardRoundRewards(
        room.roomId,
        results.roundNumber,
        results.localPlayerReward,
        results.localPlayerXpEarned,
        results.localPlayerWon,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Vote could not be submitted.');
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [awardRoundRewards, isTransitioning, player, room, selectedVoteTargetId]);

  const triggerPostMatchInterstitial = useCallback(async () => {
    setIsInterstitialShowing(true);
    try {
      await services.ads.showPostMatchInterstitial();
    } finally {
      if (mountedRef.current) {
        setIsInterstitialShowing(false);
      }
    }
  }, []);

  const playNextRound = useCallback(async () => {
    if (!room || room.phase !== 'RESULTS' || isTransitioning) return;
    const fee = room.entryFee > 0 ? room.entryFee : 0;
    if (fee > 0 && services.economy.getWallet().balance < fee) {
      setInsufficientCoinsPrompt({
        requiredCoins: fee,
        currentBalance: services.economy.getWallet().balance,
        label: 'Next Round',
      });
      setErrorMessage(
        `You need ${fee} coins to play the next round. Watch an ad to earn coins!`,
      );
      return;
    }

    setIsTransitioning(true);
    setErrorMessage(null);
    try {
      if (fee > 0) {
        const feeRes = await services.economy.deductRankedEntryFee(
          `${room.roomId}:r${room.roundNumber + 1}`,
          fee,
        );
        if (!feeRes.ok) {
          setErrorMessage(feeRes.errorMessage ?? `Need ${fee} coins for next round.`);
          return;
        }
      }
      await triggerPostMatchInterstitial();
      setSelectedCategory(null);
      setSelectedVoteTargetId(null);
      setPrivateState(null);
      setLevelUpFeedback(null);
      await services.engine.prepareNextRound(room.roomId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start next round.');
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [isTransitioning, room, triggerPostMatchInterstitial]);

  /**
   * Real "Join Another Room" flow: queries live available rooms (Firestore in production,
   * never a fake/dummy room) excluding the current room, and surfaces an honest message
   * if no other open room exists.
   */
  const joinAnotherRoom = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!player) return { ok: false, error: 'Sign in first.' };
    setIsTransitioning(true);
    setErrorMessage(null);
    try {
      const currentRoomId = activeRoomIdRef.current;
      const rooms = services.room.refreshActiveRooms
        ? await services.room.refreshActiveRooms()
        : services.room.listActiveRooms();
      const target = rooms.find(
        (r) =>
          r.roomId !== currentRoomId &&
          r.phase === 'LOBBY' &&
          r.playerCount < r.maxPlayers,
      );

      if (!target) {
        const msg =
          'No other live rooms available right now. Share your room code or return to the lobby!';
        setErrorMessage(msg);
        return { ok: false, error: msg };
      }

      await leaveRoom();
      const joinRes = await joinByCode(target.roomCode);
      if (!joinRes.ok) {
        setErrorMessage(joinRes.error ?? 'Could not join that room.');
      }
      return joinRes;
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [joinByCode, leaveRoom, player]);

  const returnToLobbyFromResults = useCallback(async () => {
    if (!room || isTransitioning) return;
    setIsTransitioning(true);
    try {
      if (room.phase === 'RESULTS') {
        await triggerPostMatchInterstitial();
      }
      setSelectedCategory(null);
      setSelectedVoteTargetId(null);
      setPrivateState(null);
      setLevelUpFeedback(null);
      await services.engine.returnToLobby(room.roomId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to return to lobby.');
    } finally {
      if (mountedRef.current) {
        setIsTransitioning(false);
      }
    }
  }, [isTransitioning, room, triggerPostMatchInterstitial]);

  const toggleMic = useCallback(async () => {
    const nextState = await services.voice.setMicEnabled(!voice.isMicEnabled);
    if (activeRoomIdRef.current && player) {
      services.room.setPlayerMuted(activeRoomIdRef.current, player.id, !nextState.isMicEnabled);
    }
  }, [player, voice.isMicEnabled]);

  const toggleSpeaker = useCallback(async () => {
    await services.voice.setSpeakerEnabled(!voice.isSpeakerEnabled);
  }, [voice.isSpeakerEnabled]);

  const retryMicPermission = useCallback(async () => {
    const perm = await services.voice.requestMicrophonePermission();
    if (perm === 'granted') {
      const next = await services.voice.setMicEnabled(true);
      if (activeRoomIdRef.current && player) {
        services.room.setPlayerMuted(activeRoomIdRef.current, player.id, !next.isMicEnabled);
      }
    }
  }, [player]);

  const setSimulatedMicPermission = useCallback(
    (state: MicPermissionState) => {
      services.voice.setSimulatedPermission(state);
      if (activeRoomIdRef.current && player && state !== 'granted') {
        services.room.setPlayerMuted(activeRoomIdRef.current, player.id, true);
      }
    },
    [player],
  );

  const clearError = useCallback(() => setErrorMessage(null), []);
  const clearInsufficientCoinsPrompt = useCallback(() => setInsufficientCoinsPrompt(null), []);

  const sendRoomChat = useCallback(
    (rawMessage: string): { ok: boolean; errorMessage?: string } => {
      if (!player || !activeRoomIdRef.current) {
        return { ok: false, errorMessage: 'Join a room first.' };
      }

      const rate = rateLimiter.check(`chat:${player.id}`, RATE_LIMIT_POLICIES.chat);
      if (!rate.allowed) {
        const msg = `Slow down! Wait ${(rate.retryAfterMs / 1000).toFixed(1)}s before sending another message.`;
        setErrorMessage(msg);
        return { ok: false, errorMessage: msg };
      }

      const sanitized = sanitizeChatMessage(rawMessage);
      if (!sanitized.ok) {
        setErrorMessage(sanitized.reason ?? 'Message blocked.');
        return { ok: false, errorMessage: sanitized.reason };
      }

      // Block players from leaking their assigned/secret word in chat during an active round
      const isActiveWordRound =
        room &&
        (room.phase === 'WORD_REVEAL' ||
          room.phase === 'DISCUSSION' ||
          room.phase === 'PLAYER_VOTE');
      if (isActiveWordRound && privateState?.assignedWord) {
        const leak = checkChatLeaksSecretWord(sanitized.value, privateState.assignedWord);
        if (leak.blocked) {
          const warning = 'Blocked! You cannot send your assigned word in chat.';
          setErrorMessage(warning);
          return { ok: false, errorMessage: warning };
        }
      }

      services.room.appendLog(
        activeRoomIdRef.current,
        'chat',
        `${player.displayName}: ${sanitized.value}`,
        player.id,
      );
      return { ok: true };
    },
    [player, privateState, room],
  );

  return {
    room,
    privateState,
    voice,
    honorToast,
    activeRooms,
    levelUpFeedback,
    selectedCategory,
    selectedVoteTargetId,
    isJoining,
    isTransitioning,
    isInterstitialShowing,
    autoStartCountdown,
    isVoiceReconnecting,
    insufficientCoinsPrompt,
    clearInsufficientCoinsPrompt,
    errorMessage,
    clearError,
    refreshActiveRooms,
    enterRoom,
    joinByCode,
    rejoinActiveRoom,
    leaveRoom,
    toggleReadyAndMaybeStart,
    voteCategory,
    skipWordReveal,
    doneSpeakingNextTurn,
    skipToVotePhase,
    selectVoteTarget,
    confirmPlayerVote,
    playNextRound,
    joinAnotherRoom,
    returnToLobbyFromResults,
    toggleMic,
    toggleSpeaker,
    retryMicPermission,
    setSimulatedMicPermission,
    sendRoomChat,
  };
}
