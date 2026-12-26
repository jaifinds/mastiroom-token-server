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
  private remoteRooms = new Map<string, RoomPublicState>();
  private remoteListeners = new Map<string, Set<RoomStateListener>>();

  private emitRemote(roomId: string, next: RoomPublicState): void {
    this.remoteRooms.set(roomId, next);
    const listeners = this.remoteListeners.get(roomId);
    if (listeners) {
      for (const listener of listeners) {
        listener(next);
      }
    }
  }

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

  private cachedActiveRooms: ActiveRoomSummary[] = [];

  listActiveRooms(): ActiveRoomSummary[] {
    if (this.cachedActiveRooms.length > 0) {
      return this.cachedActiveRooms.map((r) => ({ ...r }));
    }
    return this.delegate.listActiveRooms();
  }

  async refreshActiveRooms(): Promise<ActiveRoomSummary[]> {
    try {
      const docs = await this.firestore.queryCollection<Record<string, unknown>>('rooms', [
        { field: 'isPrivate', op: '==', value: false },
        { field: 'phase', op: '==', value: 'LOBBY' },
      ]);
      const summaries: ActiveRoomSummary[] = [];
      for (const doc of docs) {
        const data = doc.data;
        const players = Array.isArray(data.players) ? (data.players as RoomPlayer[]) : [];
        const ownerId = typeof data.ownerPlayerId === 'string' ? data.ownerPlayerId : '';
        const host = players.find((p) => p.id === ownerId) ?? players[0];
        summaries.push({
          roomId: typeof data.roomId === 'string' ? data.roomId : doc.id,
          roomCode: typeof data.roomCode === 'string' ? data.roomCode : '',
          hostName: host?.displayName ?? 'Host',
          mode: (typeof data.mode === 'string' ? data.mode : 'quick') as ActiveRoomSummary['mode'],
          playerCount: players.length,
          maxPlayers: 6,
          phase: 'LOBBY',
        });
      }
      this.cachedActiveRooms = summaries.filter((s) => s.roomCode.length >= 4);
      return this.cachedActiveRooms.map((r) => ({ ...r }));
    } catch {
      return this.delegate.listActiveRooms();
    }
  }

  async joinRoomByCode(
    roomCode: string,
    player: CreateRoomInput['host'],
  ): Promise<{ ok: true; state: RoomPublicState } | { ok: false; error: string }> {
    const localResult = await this.delegate.joinRoomByCode(roomCode, player);
    if (localResult.ok) {
      await this.syncRoomDoc(localResult.state).catch(() => undefined);
      return localResult;
    }

    // Production multi-device join: look up real room document directly in Firestore
    const normalized = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (normalized.length < 4 || normalized.length > 6) {
      return { ok: false, error: 'Enter a valid 4–6 character room code.' };
    }

    const matches = await this.firestore
      .queryCollection<Record<string, unknown>>('rooms', [
        { field: 'roomCode', op: '==', value: normalized },
      ])
      .catch(() => []);

    if (matches.length === 0) {
      return {
        ok: false,
        error: `No live room found with code "${normalized}". Check the code or create a room!`,
      };
    }

    const doc = matches[0];
    const remote = assertNoSecretsInPublicRoom(
      doc.data as unknown as RoomPublicState,
    ) as unknown as RoomPublicState;

    const alreadyIn = Array.isArray(remote.players)
      ? remote.players.some((p) => p.id === player.id)
      : false;
    const players: RoomPlayer[] = Array.isArray(remote.players) ? [...remote.players] : [];

    if (!alreadyIn) {
      if (remote.phase !== 'LOBBY') {
        return {
          ok: false,
          error: `Room ${normalized} already started a match. Try joining another room!`,
        };
      }
      if (players.length >= (remote.maxPlayers ?? 6)) {
        return { ok: false, error: `Room ${normalized} is already full (6/6).` };
      }
      players.push({
        id: player.id,
        playerTag: player.playerTag,
        displayName: player.displayName,
        avatarId: player.avatarId,
        dpUri: player.dpUri ?? null,
        badgeId: player.badgeId,
        rank: player.rank,
        level: player.level ?? 1,
        age: player.age ?? null,
        gender: player.gender ?? null,
        seatIndex: players.length,
        isHost: false,
        isReady: false,
        isSpeaking: false,
        isMuted: false,
        isConnected: true,
        hasVotedCategory: false,
        hasVotedPlayer: false,
        isBot: false,
      });
    }

    const updated: RoomPublicState = {
      ...remote,
      roomId: remote.roomId || doc.id,
      players,
      eventLog: [
        ...(Array.isArray(remote.eventLog) ? remote.eventLog.slice(-39) : []),
        {
          id: `log-${Date.now()}-${player.id}`,
          timestamp: Date.now(),
          kind: 'join',
          message: `${player.displayName} joined room ${normalized}.`,
        },
      ],
    };
    await this.syncRoomDoc(updated).catch(() => undefined);
    this.remoteRooms.set(updated.roomId, updated);
    return { ok: true, state: updated };
  }

  async leaveRoom(roomId: string, playerId: string): Promise<void> {
    this.remoteUnsubs.get(roomId)?.();
    this.remoteUnsubs.delete(roomId);
    this.remoteListeners.delete(roomId);
    this.remoteRooms.delete(roomId);
    await this.delegate.leaveRoom(roomId, playerId);
  }

  getRoomState(roomId: string): RoomPublicState | null {
    return this.delegate.getRoomState(roomId) ?? this.remoteRooms.get(roomId) ?? null;
  }

  subscribe(roomId: string, listener: RoomStateListener): () => void {
    const unsubLocal = this.delegate.subscribe(roomId, listener);
    if (!this.remoteListeners.has(roomId)) {
      this.remoteListeners.set(roomId, new Set());
    }
    this.remoteListeners.get(roomId)!.add(listener);
    const cachedRemote = this.remoteRooms.get(roomId);
    if (cachedRemote && !this.delegate.getRoomState(roomId)) {
      listener(cachedRemote);
    }
    if (!this.remoteUnsubs.has(roomId)) {
      const unsubRemote = this.firestore.onDocSnapshot<Record<string, unknown>>(
        `rooms/${roomId}`,
        (remoteData) => {
          if (!remoteData) return;
          const base = this.delegate.getRoomState(roomId) ?? this.remoteRooms.get(roomId);
          if (!base) return;
          const safeRemote = assertNoSecretsInPublicRoom(
            {
              ...base,
              phase:
                typeof remoteData.phase === 'string'
                  ? (remoteData.phase as GamePhase)
                  : base.phase,
              roundNumber:
                typeof remoteData.roundNumber === 'number'
                  ? remoteData.roundNumber
                  : base.roundNumber,
              ownerPlayerId:
                typeof remoteData.ownerPlayerId === 'string'
                  ? remoteData.ownerPlayerId
                  : base.ownerPlayerId,
              activeCategory:
                remoteData.activeCategory === null ||
                typeof remoteData.activeCategory === 'string'
                  ? (remoteData.activeCategory as RoomPublicState['activeCategory'])
                  : base.activeCategory,
              categoryVoteCounts:
                remoteData.categoryVoteCounts &&
                typeof remoteData.categoryVoteCounts === 'object'
                  ? (remoteData.categoryVoteCounts as RoomPublicState['categoryVoteCounts'])
                  : base.categoryVoteCounts,
              phaseDeadlineMs:
                remoteData.phaseDeadlineMs === null ||
                typeof remoteData.phaseDeadlineMs === 'number'
                  ? (remoteData.phaseDeadlineMs as number | null)
                  : base.phaseDeadlineMs,
              turnState:
                remoteData.turnState === null ||
                (remoteData.turnState && typeof remoteData.turnState === 'object')
                  ? (remoteData.turnState as RoomPublicState['turnState'])
                  : base.turnState,
              players: Array.isArray(remoteData.players)
                ? (remoteData.players as RoomPlayer[])
                : base.players,
              eventLog: Array.isArray(remoteData.eventLog)
                ? (remoteData.eventLog as RoomPublicState['eventLog'])
                : base.eventLog,
              results:
                remoteData.results === null ||
                (remoteData.results && typeof remoteData.results === 'object')
                  ? (remoteData.results as RoomPublicState['results'])
                  : base.results,
            },
          ) as unknown as RoomPublicState;
          this.remoteRooms.set(roomId, safeRemote);
          listener(safeRemote);
        },
      );
      this.remoteUnsubs.set(roomId, unsubRemote);
    }
    return () => {
      this.remoteListeners.get(roomId)?.delete(listener);
      unsubLocal();
    };
  }

  subscribeHonorEntries(roomId: string, listener: HonorListener): () => void {
    return this.delegate.subscribeHonorEntries(roomId, listener);
  }

  async setPlayerReady(roomId: string, playerId: string, ready: boolean): Promise<RoomPublicState> {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      const next: RoomPublicState = {
        ...base,
        players: base.players.map((p) => (p.id === playerId ? { ...p, isReady: ready } : p)),
      };
      this.emitRemote(roomId, next);
      await this.syncRoomDoc(next).catch(() => undefined);
      return next;
    }
    const next = await this.delegate.setPlayerReady(roomId, playerId, ready);
    await this.syncRoomDoc(next).catch(() => undefined);
    return next;
  }

  updatePlayerProfileInRoom(
    roomId: string,
    playerId: string,
    patch: Partial<Pick<RoomPlayer, 'displayName' | 'avatarId' | 'dpUri' | 'badgeId' | 'level'>>,
  ): void {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      this.emitRemote(roomId, {
        ...base,
        players: base.players.map((p) => (p.id === playerId ? { ...p, ...patch } : p)),
      });
      return;
    }
    this.delegate.updatePlayerProfileInRoom(roomId, playerId, patch);
  }

  setPlayerMuted(roomId: string, playerId: string, muted: boolean): void {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      this.emitRemote(roomId, {
        ...base,
        players: base.players.map((p) => (p.id === playerId ? { ...p, isMuted: muted } : p)),
      });
      return;
    }
    this.delegate.setPlayerMuted(roomId, playerId, muted);
  }

  setSpeakingPlayers(roomId: string, speakingIds: string[]): void {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      const active = new Set(speakingIds);
      this.emitRemote(roomId, {
        ...base,
        players: base.players.map((p) => ({ ...p, isSpeaking: active.has(p.id) })),
      });
      return;
    }
    this.delegate.setSpeakingPlayers(roomId, speakingIds);
  }

  appendLog(
    roomId: string,
    kind: RoomPublicState['eventLog'][number]['kind'],
    message: string,
    senderId?: string,
  ): void {
    const localRoom = this.delegate.getRoomState(roomId);
    if (!localRoom && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      this.emitRemote(roomId, {
        ...base,
        eventLog: [
          ...base.eventLog.slice(-39),
          {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: Date.now(),
            kind,
            message,
          },
        ],
      });
    } else {
      this.delegate.appendLog(roomId, kind, message);
    }
    if (kind === 'chat') {
      const resolvedSenderId = senderId || this.getRoomState(roomId)?.ownerPlayerId || '';
      if (!resolvedSenderId) return;
      const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      void this.firestore
        .setDoc(`rooms/${roomId}/messages/${msgId}`, {
          senderId: resolvedSenderId,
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
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const next = updater(this.remoteRooms.get(roomId)!);
      this.emitRemote(roomId, next);
      void this.syncRoomDoc(next).catch(() => undefined);
      return next;
    }
    const next = this.delegate.updateRoomInternal(roomId, updater);
    void this.syncRoomDoc(next).catch(() => undefined);
    return next;
  }

  getPhase(roomId: string): GamePhase | null {
    return this.getRoomState(roomId)?.phase ?? null;
  }
}
