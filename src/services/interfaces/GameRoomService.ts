import type {
  ActiveRoomSummary,
  CreateRoomInput,
  GamePhase,
  HonorAnnouncement,
  RoomPlayer,
  RoomPublicState,
} from '@/types';

export type RoomStateListener = (state: RoomPublicState) => void;
export type HonorListener = (announcement: HonorAnnouncement) => void;

/**
 * Contract for public room synchronization (Mock now -> Firebase Firestore/RTDB later).
 * SECURITY INVARIANT: GameRoomService NEVER stores or broadcasts secret words or Spy IDs.
 */
export interface GameRoomService {
  createRoom(input: CreateRoomInput): Promise<RoomPublicState>;
  listActiveRooms(): ActiveRoomSummary[];
  refreshActiveRooms?(): Promise<ActiveRoomSummary[]>;
  joinRoomByCode(
    roomCode: string,
    player: CreateRoomInput['host'],
  ): Promise<{ ok: true; state: RoomPublicState } | { ok: false; error: string }>;
  leaveRoom(roomId: string, playerId: string): Promise<void>;
  sendHeartbeat?(roomId: string, playerId: string): Promise<void>;
  fetchRoomForRejoin?(roomId: string): Promise<RoomPublicState | null>;
  getRoomState(roomId: string): RoomPublicState | null;
  subscribe(roomId: string, listener: RoomStateListener): () => void;
  subscribeHonorEntries(roomId: string, listener: HonorListener): () => void;
  setPlayerReady(roomId: string, playerId: string, ready: boolean): Promise<RoomPublicState>;
  updatePlayerProfileInRoom(
    roomId: string,
    playerId: string,
    patch: Partial<
      Pick<
        RoomPlayer,
        'displayName' | 'avatarId' | 'dpUri' | 'badgeId' | 'level' | 'equippedCosmetics'
      >
    >,
  ): void;
  setPlayerMuted(roomId: string, playerId: string, muted: boolean): void;
  setSpeakingPlayers(roomId: string, speakingIds: string[]): void;
  appendLog(
    roomId: string,
    kind: RoomPublicState['eventLog'][number]['kind'],
    message: string,
    senderId?: string,
  ): void;
  updateRoomInternal(
    roomId: string,
    updater: (current: RoomPublicState) => RoomPublicState,
  ): RoomPublicState;
  getPhase(roomId: string): GamePhase | null;
}
