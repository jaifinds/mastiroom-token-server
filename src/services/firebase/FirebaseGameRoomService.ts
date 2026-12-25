import { stripDangerousKeys } from '@/security';
import type { GameRoomService, HonorListener, RoomStateListener } from '@/services/interfaces';
import type {
  ActiveRoomSummary,
  CreateRoomInput,
  GamePhase,
  RoomPlayer,
  RoomPublicState,
} from '@/types';
import type { FirestoreDriver } from './firebaseTypes';

const FORBIDDEN_ROOM_KEYS = ['spyPlayerId', 'civilianWord', 'spyWord', 'assignedWord', 'isSpy'];

function assertNoSecretsInPublicRoom(room: RoomPublicState): Record<string, unknown> {
  const safe = stripDangerousKeys(room as unknown as Record<string, unknown>);
  for (const key of FORBIDDEN_ROOM_KEYS) {
    delete safe[key];
  }
  return safe;
}

/**
 * Production-ready Firestore GameRoomService adapter.
 * Keeps an in-memory local projection via `delegate` while syncing public room docs
 * to `rooms/{roomId}` (and chat messages to `rooms/{roomId}/messages`) with forbidden
 * secret fields stripped before every Firestore write.
 */
export class FirebaseGameRoomService implements GameRoomService {
  private readonly firestore: FirestoreDriver;
  private readonly delegate: GameRoomService;
  private remoteUnsubs = new Map<string, () => void>();

  constructor(firestore: FirestoreDriver, delegate: GameRoomService) {
    this.firestore = firestore;
    this.delegate = delegate;
  }

  private async syncRoomDoc(room: RoomPublicState): Promise<void> {
    await this.firestore.setDoc(
      `rooms/${room.roomId}`,
      assertNoSecretsInPublicRoom(room),
      true,
    );
  }

  async createRoom(input: CreateRoomInput): Promise<RoomPublicState> {
    const room = await this.delegate.createRoom(input);
    await this.syncRoomDoc(room).catch(() => undefined);
    return room;
  }

  listActiveRooms(): ActiveRoomSummary[] {
    return this.delegate.listActiveRooms();
  }

  async joinRoomByCode(
    roomCode: string,
    player: CreateRoomInput['host'],
  ): Promise<{ ok: true; state: RoomPublicState } | { ok: false; error: string }> {
    const result = await this.delegate.joinRoomByCode(roomCode, player);
    if (result.ok) {
      await this.syncRoomDoc(result.state).catch(() => undefined);
    }
    return result;
  }

  async leaveRoom(roomId: string, playerId: string): Promise<void> {
    this.remoteUnsubs.get(roomId)?.();
    this.remoteUnsubs.delete(roomId);
    await this.delegate.leaveRoom(roomId, playerId);
  }

  getRoomState(roomId: string): RoomPublicState | null {
    return this.delegate.getRoomState(roomId);
  }

  subscribe(roomId: string, listener: RoomStateListener): () => void {
    const unsubLocal = this.delegate.subscribe(roomId, listener);
    if (!this.remoteUnsubs.has(roomId)) {
      const unsubRemote = this.firestore.onDocSnapshot<Record<string, unknown>>(
        `rooms/${roomId}`,
        (remoteData) => {
          if (!remoteData) return;
          const local = this.delegate.getRoomState(roomId);
          if (!local) return;
          const safeRemote = assertNoSecretsInPublicRoom(
            {
              ...local,
              phase:
                typeof remoteData.phase === 'string'
                  ? (remoteData.phase as GamePhase)
                  : local.phase,
              roundNumber:
                typeof remoteData.roundNumber === 'number'
                  ? remoteData.roundNumber
                  : local.roundNumber,
              ownerPlayerId:
                typeof remoteData.ownerPlayerId === 'string'
                  ? remoteData.ownerPlayerId
                  : local.ownerPlayerId,
              activeCategory:
                remoteData.activeCategory === null ||
                typeof remoteData.activeCategory === 'string'
                  ? (remoteData.activeCategory as RoomPublicState['activeCategory'])
                  : local.activeCategory,
              categoryVoteCounts:
                remoteData.categoryVoteCounts &&
                typeof remoteData.categoryVoteCounts === 'object'
                  ? (remoteData.categoryVoteCounts as RoomPublicState['categoryVoteCounts'])
                  : local.categoryVoteCounts,
              phaseDeadlineMs:
                remoteData.phaseDeadlineMs === null ||
                typeof remoteData.phaseDeadlineMs === 'number'
                  ? (remoteData.phaseDeadlineMs as number | null)
                  : local.phaseDeadlineMs,
              turnState:
                remoteData.turnState === null ||
                (remoteData.turnState && typeof remoteData.turnState === 'object')
                  ? (remoteData.turnState as RoomPublicState['turnState'])
                  : local.turnState,
              players: Array.isArray(remoteData.players)
                ? (remoteData.players as RoomPlayer[])
                : local.players,
              eventLog: Array.isArray(remoteData.eventLog)
                ? (remoteData.eventLog as RoomPublicState['eventLog'])
                : local.eventLog,
              results:
                remoteData.results === null ||
                (remoteData.results && typeof remoteData.results === 'object')
                  ? (remoteData.results as RoomPublicState['results'])
                  : local.results,
            },
          ) as unknown as RoomPublicState;
          listener(safeRemote);
        },
      );
      this.remoteUnsubs.set(roomId, unsubRemote);
    }
    return () => {
      unsubLocal();
    };
  }

  subscribeHonorEntries(roomId: string, listener: HonorListener): () => void {
    return this.delegate.subscribeHonorEntries(roomId, listener);
  }

  async setPlayerReady(roomId: string, playerId: string, ready: boolean): Promise<RoomPublicState> {
    const next = await this.delegate.setPlayerReady(roomId, playerId, ready);
    await this.syncRoomDoc(next).catch(() => undefined);
    return next;
  }

  updatePlayerProfileInRoom(
    roomId: string,
    playerId: string,
    patch: Partial<Pick<RoomPlayer, 'displayName' | 'avatarId' | 'dpUri' | 'badgeId' | 'level'>>,
  ): void {
    this.delegate.updatePlayerProfileInRoom(roomId, playerId, patch);
  }

  setPlayerMuted(roomId: string, playerId: string, muted: boolean): void {
    this.delegate.setPlayerMuted(roomId, playerId, muted);
  }

  setSpeakingPlayers(roomId: string, speakingIds: string[]): void {
    this.delegate.setSpeakingPlayers(roomId, speakingIds);
  }

  appendLog(
    roomId: string,
    kind: RoomPublicState['eventLog'][number]['kind'],
    message: string,
  ): void {
    this.delegate.appendLog(roomId, kind, message);
    if (kind === 'chat') {
      const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      void this.firestore
        .setDoc(`rooms/${roomId}/messages/${msgId}`, {
          senderId: this.delegate.getRoomState(roomId)?.ownerPlayerId ?? 'unknown',
          text: message.slice(0, 120),
          createdAt: Date.now(),
        })
        .catch(() => undefined);
    }
  }

  updateRoomInternal(
    roomId: string,
    updater: (current: RoomPublicState) => RoomPublicState,
  ): RoomPublicState {
    const next = this.delegate.updateRoomInternal(roomId, updater);
    void this.syncRoomDoc(next).catch(() => undefined);
    return next;
  }

  getPhase(roomId: string): GamePhase | null {
    return this.delegate.getPhase(roomId);
  }
}
