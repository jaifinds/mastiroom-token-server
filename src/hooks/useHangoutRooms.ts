import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { buildPublicCosmeticsFromWallet, computeAgeFromDob } from '@/domain';
import { shouldReconnectVoiceOnResume } from '@/domain/voiceRecovery';
import { services } from '@/services/ServiceContainer';
import type {
  CreateHangoutRoomInput,
  HangoutTopic,
  HangoutVoiceRoom,
  PlayerProfile,
  VoiceRoomState,
} from '@/types';

export function useHangoutRooms(
  player: PlayerProfile | null,
  equippedAvatarId: string,
  equippedBadgeId: string,
) {
  const [rooms, setRooms] = useState<HangoutVoiceRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<HangoutVoiceRoom | null>(null);
  const [voice, setVoice] = useState<VoiceRoomState>(() => services.voice.getState());
  const [isVoiceReconnecting, setIsVoiceReconnecting] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const activeRoomIdRef = useRef<string | null>(null);
  const activeRoomRef = useRef<HangoutVoiceRoom | null>(null);
  const voiceReconnectInFlightRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const unsubRoomRef = useRef<(() => void) | null>(null);
  const playerId = player?.id ?? null;

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  const buildParticipant = useCallback((): CreateHangoutRoomInput['host'] | null => {
    if (!player) return null;
    return {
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
  }, [equippedAvatarId, equippedBadgeId, player]);

  useEffect(() => {
    mountedRef.current = true;
    const unsubList = services.hangout.subscribeRooms((nextRooms) => {
      if (mountedRef.current) setRooms(nextRooms);
    });
    const unsubVoice = services.voice.subscribe((nextVoice) => {
      if (!mountedRef.current) return;
      setVoice(nextVoice);
      if (nextVoice.connectionState === 'connected') {
        setIsVoiceReconnecting(false);
      }
      if (activeRoomIdRef.current) {
        services.hangout.setSpeakingParticipants(
          activeRoomIdRef.current,
          nextVoice.speakingPlayerIds,
        );
      }
    });
    const appSub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      // Returning from background: keep session alive and gently reconnect LiveKit if dropped
      if (
        prev !== 'active' &&
        nextState === 'active' &&
        activeRoomRef.current &&
        playerId &&
        !voiceReconnectInFlightRef.current &&
        shouldReconnectVoiceOnResume(services.voice.getState().connectionState, true)
      ) {
        const currentRoom = activeRoomRef.current;
        voiceReconnectInFlightRef.current = true;
        setIsVoiceReconnecting(true);
        void services.voice
          .connect(
            currentRoom.roomId,
            playerId,
            currentRoom.participants.map((p) => p.id),
          )
          .finally(() => {
            voiceReconnectInFlightRef.current = false;
            if (mountedRef.current) setIsVoiceReconnecting(false);
          });
      }
    });
    return () => {
      mountedRef.current = false;
      unsubList();
      unsubVoice();
      appSub.remove();
      unsubRoomRef.current?.();
    };
  }, [playerId]);

  const attachRoom = useCallback(
    async (room: HangoutVoiceRoom, localPlayerId: string) => {
      unsubRoomRef.current?.();
      activeRoomIdRef.current = room.roomId;
      setActiveRoom(room);
      unsubRoomRef.current = services.hangout.subscribeRoom(room.roomId, (next) => {
        if (mountedRef.current) {
          setActiveRoom(next);
        }
      });
      await services.voice.connect(
        room.roomId,
        localPlayerId,
        room.participants.map((p) => p.id),
      );
      services.voice.setActiveRoundPhase(true);
    },
    [],
  );

  const createRoom = useCallback(
    async (title: string, topic: HangoutTopic): Promise<{ ok: boolean; error?: string }> => {
      const host = buildParticipant();
      if (!host) return { ok: false, error: 'Sign in first.' };
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const res = await services.hangout.createRoom({ title, topic, maxSeats: 8, host });
        if (!res.ok) {
          setErrorMessage(res.error);
          return { ok: false, error: res.error };
        }
        await attachRoom(res.room, host.id);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to create voice room.';
        setErrorMessage(msg);
        return { ok: false, error: msg };
      } finally {
        if (mountedRef.current) setIsBusy(false);
      }
    },
    [attachRoom, buildParticipant],
  );

  const joinRoom = useCallback(
    async (roomId: string): Promise<{ ok: boolean; error?: string }> => {
      const host = buildParticipant();
      if (!host) return { ok: false, error: 'Sign in first.' };
      setIsBusy(true);
      setErrorMessage(null);
      try {
        const res = await services.hangout.joinRoom(roomId, host);
        if (!res.ok) {
          setErrorMessage(res.error);
          return { ok: false, error: res.error };
        }
        await attachRoom(res.room, host.id);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to join voice room.';
        setErrorMessage(msg);
        return { ok: false, error: msg };
      } finally {
        if (mountedRef.current) setIsBusy(false);
      }
    },
    [attachRoom, buildParticipant],
  );

  const quickJoin = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const host = buildParticipant();
    if (!host) return { ok: false, error: 'Sign in first.' };
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const res = await services.hangout.quickJoin(host);
      if (!res.ok) {
        setErrorMessage(res.error);
        return { ok: false, error: res.error };
      }
      await attachRoom(res.room, host.id);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to quick join.';
      setErrorMessage(msg);
      return { ok: false, error: msg };
    } finally {
      if (mountedRef.current) setIsBusy(false);
    }
  }, [attachRoom, buildParticipant]);

  const leaveRoom = useCallback(async () => {
    const roomId = activeRoomIdRef.current;
    unsubRoomRef.current?.();
    unsubRoomRef.current = null;
    activeRoomIdRef.current = null;
    setActiveRoom(null);
    setErrorMessage(null);
    if (roomId && player) {
      await services.hangout.leaveRoom(roomId, player.id).catch(() => undefined);
    }
    await services.voice.disconnect().catch(() => undefined);
  }, [player]);

  const toggleMic = useCallback(async () => {
    const next = await services.voice.setMicEnabled(!voice.isMicEnabled);
    if (activeRoomIdRef.current && player) {
      await services.hangout
        .setParticipantMuted(activeRoomIdRef.current, player.id, !next.isMicEnabled)
        .catch(() => undefined);
    }
  }, [player, voice.isMicEnabled]);

  const toggleSpeaker = useCallback(async () => {
    await services.voice.setSpeakerEnabled(!voice.isSpeakerEnabled);
  }, [voice.isSpeakerEnabled]);

  const sendMessage = useCallback(
    async (rawText: string): Promise<{ ok: boolean; error?: string }> => {
      if (!activeRoomIdRef.current || !player) {
        return { ok: false, error: 'Join a voice room first.' };
      }
      const res = await services.hangout.sendMessage(
        activeRoomIdRef.current,
        player.id,
        player.displayName,
        rawText,
      );
      if (!res.ok) {
        setErrorMessage(res.error);
        return { ok: false, error: res.error };
      }
      return { ok: true };
    },
    [player],
  );

  const clearError = useCallback(() => setErrorMessage(null), []);

  return {
    rooms,
    activeRoom,
    voice,
    isVoiceReconnecting,
    isBusy,
    errorMessage,
    clearError,
    createRoom,
    joinRoom,
    quickJoin,
    leaveRoom,
    toggleMic,
    toggleSpeaker,
    sendMessage,
  };
}
