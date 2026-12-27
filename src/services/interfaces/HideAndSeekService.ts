import type { HideAndSeekJoinProfile } from '@/domain/hideAndSeek';
import type {
  HideAndSeekPropKind,
  HideAndSeekRoomState,
  HideAndSeekRoomSummary,
  HideAndSeekSettings,
  HideAndSeekVector3,
} from '@/types/hideAndSeek';

export interface HideAndSeekService {
  listOpenRooms(): Promise<HideAndSeekRoomSummary[]>;
  matchOrCreateRoom(
    player: HideAndSeekJoinProfile,
    isPublic: boolean,
  ): Promise<HideAndSeekRoomState>;
  joinRoomByCode(
    roomCode: string,
    player: HideAndSeekJoinProfile,
  ): Promise<{ ok: true; room: HideAndSeekRoomState } | { ok: false; error: string }>;
  leaveRoom(roomId: string, playerId: string): Promise<void>;
  sendHeartbeat(roomId: string, playerId: string): Promise<void>;
  fetchRoomForRejoin(roomId: string): Promise<HideAndSeekRoomState | null>;
  setRoomPublic(roomId: string, isPublic: boolean): Promise<HideAndSeekRoomState>;
  startMatch(roomId: string, requesterId: string): Promise<HideAndSeekRoomState>;
  advancePhase(roomId: string): Promise<HideAndSeekRoomState>;
  returnToLobby(roomId: string): Promise<HideAndSeekRoomState>;
  syncPlayerTransform(
    roomId: string,
    playerId: string,
    position: HideAndSeekVector3,
    yaw: number,
    isMoving: boolean,
  ): Promise<void>;
  updatePropState(
    roomId: string,
    playerId: string,
    propKind: HideAndSeekPropKind | null,
    propRotationDeg: number,
  ): Promise<void>;
  persistRoomState(room: HideAndSeekRoomState): Promise<void>;
  sendEmote(
    roomId: string,
    senderId: string,
    emoji: string,
  ): Promise<void>;
  subscribeRoom(
    roomId: string,
    listener: (room: HideAndSeekRoomState | null) => void,
  ): () => void;
  loadSettings(): Promise<HideAndSeekSettings>;
  saveSettings(settings: HideAndSeekSettings): Promise<void>;
}
