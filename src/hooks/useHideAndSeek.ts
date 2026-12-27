import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  DEFAULT_HIDE_AND_SEEK_COOLDOWNS,
  DEFAULT_HIDE_AND_SEEK_SETTINGS,
  HIDE_AND_SEEK_CONSTANTS,
  computeCooldownSecondsLeft,
  computeMidGameExitPenalty,
  computeRemainingSeconds,
  cycleSpectatorTarget,
  performSeekerAttack,
  rotatePlayerProp,
  toggleTransformProp,
  triggerCounterAbility,
  triggerXrayVision,
} from '@/domain/hideAndSeek';
import {
  HEARTBEAT_INTERVAL_MS,
  resolveBackgroundPresenceAction,
} from '@/domain/matchPresence';
import { buildPublicCosmeticsFromWallet } from '@/domain/publicCosmetics';
import { hideAndSeekAudio } from '@/services/hideAndSeek/hideAndSeekAudio';
import type { HideAndSeekService } from '@/services/interfaces/HideAndSeekService';
import { services } from '@/services/ServiceContainer';
import {
  clearActiveMatchSession,
  saveActiveMatchSession,
} from '@/services/storage/sessionStorage';
import { triggerTrickstersHaptic } from '@/services/tricksters/trickstersHaptics';
import type { PlayerProfile } from '@/types';
import type {
  HideAndSeekAbilityCooldowns,
  HideAndSeekPropKind,
  HideAndSeekRoomState,
  HideAndSeekSettings,
  HideAndSeekVector3,
} from '@/types/hideAndSeek';

/**
 * Real-time multiplayer controller for 3D Hide and Seek inside Jokoo.
 * - Connects strictly to `services.hideAndSeek` (Firebase Firestore, zero bots/fake rooms).
 * - Spark-plan safe 10s heartbeat (keyed on primitive `roomId`/`playerId`).
 * - Lobby/game_over background -> immediate auto-kick; active match -> keep seat & Rejoin Popup.
 */
export function useHideAndSeek(
  player: PlayerProfile | null,
  equippedAvatarId: string,
  serviceOverride?: HideAndSeekService | null,
) {
  const svc = serviceOverride ?? services.hideAndSeek ?? null;
  const [room, setRoom] = useState<HideAndSeekRoomState | null>(null);
  const [settings, setSettings] = useState<HideAndSeekSettings>(DEFAULT_HIDE_AND_SEEK_SETTINGS);
  const [cooldowns, setCooldowns] = useState<HideAndSeekAbilityCooldowns>(
    DEFAULT_HIDE_AND_SEEK_COOLDOWNS,
  );
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [isMatching, setIsMatching] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [clockSecondsLeft, setClockSecondsLeft] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [smokeBurstKey, setSmokeBurstKey] = useState(0);
  const [xrayBurstKey, setXrayBurstKey] = useState(0);
  const [spectatorTargetId, setSpectatorTargetId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const unsubRef = useRef<(() => void) | null>(null);
  const leaveRoomRef = useRef<((opts?: { chargePenalty?: boolean }) => Promise<void>) | null>(null);
  const phaseRef = useRef<HideAndSeekRoomState['phase'] | null>(null);
  const roomRef = useRef<HideAndSeekRoomState | null>(null);
  const lastSyncRef = useRef(0);
  const lastSyncPosRef = useRef<HideAndSeekVector3 | null>(null);
  const lastTickSecRef = useRef<number | null>(null);
  const lastKillCountRef = useRef(0);
  const lastAlertStampRef = useRef(0);
  const lastAdvanceKeyRef = useRef<string | null>(null);

  roomRef.current = room;
  phaseRef.current = room?.phase ?? null;

  useEffect(() => {
    void hideAndSeekAudio.init(settings.bgmVolume, settings.sfxVolume);
    return () => {
      hideAndSeekAudio.dispose();
    };
    // Init once per mount; slider updates call setBgmVolume / setSfxVolume directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!svc) return;
    let active = true;
    void svc.loadSettings().then((loaded) => {
      if (!active) return;
      setSettings(loaded);
      hideAndSeekAudio.setBgmVolume(loaded.bgmVolume);
      hideAndSeekAudio.setSfxVolume(loaded.sfxVolume);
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

  const attachRoom = useCallback(
    (initial: HideAndSeekRoomState) => {
      unsubRef.current?.();
      setRoom(initial);
      setIsPublic(initial.isPublic);
      lastKillCountRef.current = initial.killFeed.length;
      if (svc) {
        unsubRef.current = svc.subscribeRoom(initial.roomId, (next) => {
          setRoom(next);
          if (!next) {
            setIsMatching(false);
            setSpectatorTargetId(null);
            setErrorMessage('This Hide and Seek room was closed.');
            void clearActiveMatchSession();
            return;
          }
          setIsPublic(next.isPublic);
          if (next.killFeed.length > lastKillCountRef.current) {
            lastKillCountRef.current = next.killFeed.length;
            hideAndSeekAudio.playSfx('eliminate');
            triggerTrickstersHaptic('explosion', true);
          }
        });
      }
    },
    [svc],
  );

  const updateSettings = useCallback(
    (patch: Partial<HideAndSeekSettings>) => {
      setSettings((prev) => {
        const next: HideAndSeekSettings = {
          cameraSensitivity:
            patch.cameraSensitivity !== undefined
              ? Math.max(0, Math.min(100, patch.cameraSensitivity))
              : prev.cameraSensitivity,
          bgmVolume:
            patch.bgmVolume !== undefined
              ? Math.max(0, Math.min(100, patch.bgmVolume))
              : prev.bgmVolume,
          sfxVolume:
            patch.sfxVolume !== undefined
              ? Math.max(0, Math.min(100, patch.sfxVolume))
              : prev.sfxVolume,
        };
        if (patch.bgmVolume !== undefined) hideAndSeekAudio.setBgmVolume(next.bgmVolume);
        if (patch.sfxVolume !== undefined) hideAndSeekAudio.setSfxVolume(next.sfxVolume);
        if (svc) void svc.saveSettings(next);
        return next;
      });
    },
    [svc],
  );

  const toggleSpeaker = useCallback(() => {
    setSpeakerMuted((prev) => {
      const next = !prev;
      hideAndSeekAudio.setSpeakerMuted(next);
      return next;
    });
  }, []);

  const toggleMic = useCallback(() => {
    setMicMuted((prev) => {
      const next = !prev;
      void services.voice.setMicEnabled(!next);
      return next;
    });
  }, []);

  const joinOrCreateLobby = useCallback(
    async (publicOverride?: boolean): Promise<boolean> => {
      if (!player) {
        setErrorMessage('Sign in first to play Hide and Seek.');
        return false;
      }
      if (!svc) {
        setErrorMessage(
          'Live Hide and Seek rooms require Firebase Firestore (EXPO_PUBLIC_USE_MOCK_SERVICES=false).',
        );
        return false;
      }
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const joined = await svc.matchOrCreateRoom(
          {
            id: player.id,
            displayName: player.displayName,
            avatarId: equippedAvatarId,
            dpUri: player.dpUri,
            rank: player.rank,
            level: player.level,
            equippedCosmetics: buildPublicCosmeticsFromWallet(services.economy.getWallet()),
          },
          publicOverride ?? isPublic,
        );
        attachRoom(joined);
        return true;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to join Hide and Seek room.');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [attachRoom, equippedAvatarId, isPublic, player, svc],
  );

  const joinByCode = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      if (!player) return { ok: false, error: 'Sign in first.' };
      if (!svc) return { ok: false, error: 'Live Hide and Seek rooms require Firestore.' };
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
    async (roomId: string): Promise<boolean> => {
      if (!svc || !player) return false;
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const fetched = await svc.fetchRoomForRejoin(roomId);
        if (!fetched || !fetched.players.some((p) => p.id === player.id)) {
          await clearActiveMatchSession();
          setErrorMessage('That Hide and Seek match is no longer active.');
          return false;
        }
        attachRoom(fetched);
        await svc.sendHeartbeat(fetched.roomId, player.id);
        return true;
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to rejoin room.');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [attachRoom, player, svc],
  );

  const leaveRoom = useCallback(
    async (options?: { chargePenalty?: boolean }) => {
      unsubRef.current?.();
      unsubRef.current = null;
      const current = roomRef.current;
      if (current && player) {
        if (options?.chargePenalty) {
          const { penaltyCoins } = computeMidGameExitPenalty(
            current.phase,
            services.economy.getWallet().balance,
          );
          if (penaltyCoins > 0) {
            await services.economy.deductEarlyExitPenalty(
              current.roomId,
              current.roundNumber,
              penaltyCoins,
            );
          }
        }
        if (svc) {
          await svc.leaveRoom(current.roomId, player.id);
        }
      }
      await clearActiveMatchSession();
      setIsMatching(false);
      setRoom(null);
      setSpectatorTargetId(null);
      setCooldowns(DEFAULT_HIDE_AND_SEEK_COOLDOWNS);
    },
    [player, svc],
  );

  useEffect(() => {
    leaveRoomRef.current = leaveRoom;
  }, [leaveRoom]);

  // Persist active match session for Rejoin Popup; clear in lobby / game_over
  const roomIdForPresence = room?.roomId ?? null;
  const roomCodeForPresence = room?.roomCode ?? null;
  const roomPhaseForPresence = room?.phase ?? null;
  const playerIdForPresence = player?.id ?? null;

  useEffect(() => {
    if (!roomIdForPresence || !roomCodeForPresence || !roomPhaseForPresence || !playerIdForPresence) {
      return;
    }
    if (resolveBackgroundPresenceAction('hide_and_seek', roomPhaseForPresence) === 'keep_and_rejoin') {
      void saveActiveMatchSession({
        game: 'hide_and_seek',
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

  // Spark-safe 10s heartbeat strictly keyed on primitive roomId/playerId
  useEffect(() => {
    if (!roomIdForPresence || !playerIdForPresence || !svc) return;
    void svc.sendHeartbeat(roomIdForPresence, playerIdForPresence);
    const hb = setInterval(() => {
      if (AppState.currentState === 'active') {
        void svc.sendHeartbeat(roomIdForPresence, playerIdForPresence);
      }
    }, HEARTBEAT_INTERVAL_MS);

    const sub = AppState.addEventListener('change', (nextState) => {
      const phase = phaseRef.current;
      if (nextState === 'background') {
        hideAndSeekAudio.setPausedForBackground(true);
        if (phase && resolveBackgroundPresenceAction('hide_and_seek', phase) === 'auto_kick') {
          void leaveRoomRef.current?.({ chargePenalty: false });
        }
      } else if (nextState === 'active') {
        hideAndSeekAudio.setPausedForBackground(false);
        void svc.sendHeartbeat(roomIdForPresence, playerIdForPresence);
      }
    });

    return () => {
      clearInterval(hb);
      sub.remove();
    };
  }, [playerIdForPresence, roomIdForPresence, svc]);

  // Countdown clock + auto phase progression driven by room host
  useEffect(() => {
    const deadline = room?.phaseDeadlineMs ?? null;
    const phase = room?.phase ?? null;
    const roomId = room?.roomId ?? null;
    const ownerId = room?.ownerPlayerId ?? null;
    const localId = player?.id ?? null;
    if (!deadline || !phase || !roomId) {
      setClockSecondsLeft(0);
      return;
    }

    const tick = () => {
      const now = Date.now();
      setNowTick(now);
      const sec = computeRemainingSeconds(deadline, now);
      setClockSecondsLeft(sec);
      if ((phase === 'hiding' || phase === 'searching') && sec > 0 && sec <= 5 && sec !== lastTickSecRef.current) {
        lastTickSecRef.current = sec;
        hideAndSeekAudio.playSfx('tick');
      }
      if (sec === 0 && svc && localId && ownerId === localId) {
        const key = `${roomId}:${phase}:${deadline}`;
        if (lastAdvanceKeyRef.current !== key) {
          lastAdvanceKeyRef.current = key;
          lastTickSecRef.current = null;
          void svc.advancePhase(roomId);
        }
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [player?.id, room?.ownerPlayerId, room?.phase, room?.phaseDeadlineMs, room?.roomId, svc]);

  // Auto-clear transient status toasts so they never stick over the 3D HUD
  useEffect(() => {
    if (!statusMessage) return;
    const t = setTimeout(() => setStatusMessage(null), 3000);
    return () => clearTimeout(t);
  }, [statusMessage]);

  // Auto-target first living player whenever local player enters/remains in spectator mode
  useEffect(() => {
    if (!room || !player) return;
    const me = room.players.find((p) => p.id === player.id);
    const spectating =
      room.phase !== 'lobby' && (Boolean(me?.isEliminated) || room.phase === 'spectating');
    if (!spectating) return;
    const aliveIds = room.players.filter((p) => !p.isEliminated).map((p) => p.id);
    if (aliveIds.length === 0) {
      setSpectatorTargetId(null);
      return;
    }
    setSpectatorTargetId((curr) => (curr && aliveIds.includes(curr) ? curr : aliveIds[0]));
  }, [player, room]);

  // Alert audio when local player is under attack
  useEffect(() => {
    if (!room || !player) return;
    const until = room.underAttackByPlayerId?.[player.id] ?? 0;
    if (until > Date.now() && until !== lastAlertStampRef.current) {
      lastAlertStampRef.current = until;
      hideAndSeekAudio.playSfx('alert');
      triggerTrickstersHaptic('question', true);
    }
  }, [player, room]);

  const togglePublic = useCallback(async () => {
    hideAndSeekAudio.playSfx('click');
    const next = !isPublic;
    setIsPublic(next);
    if (svc && room && player && room.ownerPlayerId === player.id) {
      try {
        const updated = await svc.setRoomPublic(room.roomId, next);
        setRoom(updated);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to update room privacy.');
      }
    }
  }, [isPublic, player, room, svc]);

  const handleStartMatch = useCallback(async () => {
    hideAndSeekAudio.playSfx('click');
    if (!svc || !room || !player) return;
    if (room.players.length < room.minPlayersToStart) {
      setIsMatching(true);
      setStatusMessage(
        `Matching... Waiting for ${room.minPlayersToStart - room.players.length} more real player(s) (Room ${room.roomNumber}).`,
      );
      return;
    }
    if (room.ownerPlayerId !== player.id) {
      setIsMatching(true);
      setStatusMessage('Waiting for room host to launch the match...');
      return;
    }
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const started = await svc.startMatch(room.roomId, player.id);
      setIsMatching(false);
      setRoom(started);
      setCooldowns(DEFAULT_HIDE_AND_SEEK_COOLDOWNS);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not start Hide and Seek.');
    } finally {
      setIsBusy(false);
    }
  }, [player, room, svc]);

  const dismissRoleIntro = useCallback(async () => {
    hideAndSeekAudio.playSfx('click');
    if (!svc || !room || room.phase !== 'role_intro') return;
    if (room.ownerPlayerId === player?.id) {
      const next = await svc.advancePhase(room.roomId);
      setRoom(next);
    }
  }, [player?.id, room, svc]);

  const syncLocalMovement = useCallback(
    (pos: HideAndSeekVector3, yaw: number, isMoving: boolean) => {
      const current = roomRef.current;
      if (!current || !player || !svc) return;
      const now = Date.now();
      const prev = lastSyncPosRef.current;
      const movedDist = prev ? Math.hypot(pos.x - prev.x, pos.z - prev.z) : Infinity;
      if (isMoving && now - lastSyncRef.current < 320 && movedDist < 0.35) return;
      lastSyncRef.current = now;
      lastSyncPosRef.current = { x: pos.x, y: pos.y, z: pos.z };
      void svc.syncPlayerTransform(current.roomId, player.id, pos, yaw, isMoving);
    },
    [player, svc],
  );

  const handleTransform = useCallback(
    async (preferredProp?: HideAndSeekPropKind) => {
      if (!room || !player || !svc) return;
      const now = Date.now();
      const res = toggleTransformProp(room, player.id, cooldowns, now, preferredProp);
      if (!res.ok) {
        setStatusMessage(res.error ?? 'Cannot transform right now.');
        return;
      }
      setNowTick(now);
      setCooldowns(res.cooldowns);
      setRoom(res.room);
      setSmokeBurstKey((k) => k + 1);
      hideAndSeekAudio.playSfx('transform');
      triggerTrickstersHaptic('card', true);
      const me = res.room.players.find((p) => p.id === player.id);
      await svc.updatePropState(
        res.room.roomId,
        player.id,
        res.propKind,
        me?.propRotationDeg ?? 0,
      );
    },
    [cooldowns, player, room, svc],
  );

  const handleRotateProp = useCallback(
    async (deltaDeg: number) => {
      if (!room || !player || !svc) return;
      const next = rotatePlayerProp(room, player.id, deltaDeg);
      setRoom(next);
      hideAndSeekAudio.playSfx('click');
      const me = next.players.find((p) => p.id === player.id);
      await svc.updatePropState(
        next.roomId,
        player.id,
        me?.propKind ?? null,
        me?.propRotationDeg ?? 0,
      );
    },
    [player, room, svc],
  );

  const handleXray = useCallback(async () => {
    if (!room || !player || !svc) return;
    const now = Date.now();
    const res = triggerXrayVision(room, player.id, cooldowns, now);
    if (!res.ok) {
      setStatusMessage(res.error ?? 'X-ray Vision recharging.');
      return;
    }
    setNowTick(now);
    setCooldowns(res.cooldowns);
    setRoom(res.room);
    setXrayBurstKey((k) => k + 1);
    hideAndSeekAudio.playSfx('xray');
    triggerTrickstersHaptic('tap', true);
    await svc.persistRoomState(res.room);
  }, [cooldowns, player, room, svc]);

  const handleCounter = useCallback(async () => {
    if (!room || !player || !svc) return;
    const now = Date.now();
    const res = triggerCounterAbility(room, player.id, cooldowns, now);
    if (!res.ok) {
      setStatusMessage(res.error ?? 'Counter recharging.');
      return;
    }
    setNowTick(now);
    setCooldowns(res.cooldowns);
    setRoom(res.room);
    hideAndSeekAudio.playSfx('counter');
    triggerTrickstersHaptic('question', true);
    setStatusMessage(res.stunnedSeekerId ? 'Seeker stunned for 3s!' : 'No seeker in range.');
    await svc.persistRoomState(res.room);
  }, [cooldowns, player, room, svc]);

  const handleAttack = useCallback(async () => {
    if (!room || !player || !svc) return;
    const now = Date.now();
    const res = performSeekerAttack(room, player.id, undefined, cooldowns, now);
    if (!res.ok) {
      setStatusMessage(res.error ?? 'Cannot attack right now.');
      return;
    }
    setNowTick(now);
    if (res.cooldowns) setCooldowns(res.cooldowns);
    setRoom(res.room);
    if (res.eliminatedPlayerId) {
      hideAndSeekAudio.playSfx('eliminate');
      triggerTrickstersHaptic('explosion', true);
    } else {
      hideAndSeekAudio.playSfx('alert');
      setStatusMessage('Missed! Attack frequency reduced.');
    }
    await svc.persistRoomState(res.room);
  }, [cooldowns, player, room, svc]);

  const handleSendEmote = useCallback(
    async (emoji: string) => {
      if (!room || !player || !svc) return;
      hideAndSeekAudio.playSfx('click');
      await svc.sendEmote(room.roomId, player.id, emoji);
    },
    [player, room, svc],
  );

  const handleReturnToLobby = useCallback(async () => {
    if (!room || !svc) return;
    const next = await svc.returnToLobby(room.roomId);
    setRoom(next);
    setIsMatching(false);
    setCooldowns(DEFAULT_HIDE_AND_SEEK_COOLDOWNS);
    setSpectatorTargetId(null);
    setStatusMessage(null);
  }, [room, svc]);

  const cycleSpectator = useCallback(
    (direction: 'prev' | 'next') => {
      if (!room) return;
      const aliveIds = room.players.filter((p) => !p.isEliminated).map((p) => p.id);
      hideAndSeekAudio.playSfx('click');
      setSpectatorTargetId((curr) => cycleSpectatorTarget(aliveIds, curr, direction));
    },
    [room],
  );

  const localPlayer = room?.players.find((p) => p.id === player?.id) ?? null;
  const isUnderAttack = Boolean(
    room && player && (room.underAttackByPlayerId?.[player.id] ?? 0) > nowTick,
  );
  const isXrayActive = Boolean(
    room && player && (room.xrayPulseByPlayerId?.[player.id] ?? 0) > nowTick,
  );

  return {
    room,
    localPlayer,
    settings,
    updateSettings,
    speakerMuted,
    micMuted,
    toggleSpeaker,
    toggleMic,
    isPublic,
    togglePublic,
    isMatching,
    isBusy,
    clockSecondsLeft,
    smokeBurstKey,
    xrayBurstKey,
    isUnderAttack,
    isXrayActive,
    spectatorTargetId,
    cycleSpectator,
    transformSecondsLeft: computeCooldownSecondsLeft(cooldowns.transformReadyAtMs, nowTick),
    xraySecondsLeft: computeCooldownSecondsLeft(cooldowns.xrayReadyAtMs, nowTick),
    counterSecondsLeft: computeCooldownSecondsLeft(cooldowns.counterReadyAtMs, nowTick),
    attackSecondsLeft: computeCooldownSecondsLeft(cooldowns.attackReadyAtMs, nowTick),
    statusMessage,
    clearStatus: () => setStatusMessage(null),
    errorMessage,
    clearError: () => setErrorMessage(null),
    joinOrCreateLobby,
    joinByCode,
    rejoinRoom,
    leaveRoom,
    handleStartMatch,
    dismissRoleIntro,
    syncLocalMovement,
    handleTransform,
    handleRotateProp,
    handleXray,
    handleCounter,
    handleAttack,
    handleSendEmote,
    handleReturnToLobby,
    midGamePenaltyCoins: HIDE_AND_SEEK_CONSTANTS.midGameLeavePenaltyCoins,
  };
}
